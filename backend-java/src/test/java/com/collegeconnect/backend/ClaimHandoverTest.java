package com.collegeconnect.backend;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The claim lifecycle, end to end.
 *
 * This is the flow that did not work at all before: the accept endpoint existed
 * but nothing could reach it, so no claim could ever progress past {@code pending}
 * and no item could ever be marked returned. Each test below pins one step of the
 * repaired path, or one of the boundaries that keeps it honest.
 */
@DisplayName("Claim lifecycle and secure handover")
class ClaimHandoverTest extends ApiTestBase {

    private Cookie holder;   // reports a FOUND item, so physically holds it
    private Cookie owner;    // claims it, so the item belongs to them
    private Cookie bystander;
    private long itemId;

    private static final String PROOF =
            "It is my bag - there is a blue notebook with mechanical drawings inside "
                    + "and the zip pull on the front pocket is snapped off.";

    @BeforeEach
    void setUp() throws Exception {
        holder = signIn("leila@demo.edu");
        owner = signIn("jonas@demo.edu");
        bystander = signIn("sam@demo.edu");

        // A fresh found item per test, so tests never contend over seeded state.
        var created = mvc.perform(authedPost("/api/items", holder, Map.of(
                        "type", "found",
                        "title", "Charcoal rucksack with a torn strap",
                        "description", "Charcoal grey rucksack, left strap is torn near the buckle, "
                                + "contains a blue notebook and a phone charger.",
                        "category", "Bags",
                        "location", "Under a table in the ground floor cafe")))
                .andExpect(status().isCreated())
                .andReturn();

        itemId = body(created).get("id").asLong();
    }

    private long openClaim() throws Exception {
        var created = mvc.perform(authedPost("/api/claims", owner,
                        Map.of("itemId", itemId, "message", PROOF)))
                .andExpect(status().isCreated())
                .andReturn();
        return body(created).get("id").asLong();
    }

    // ------------------------------------------------------------------
    // The happy path
    // ------------------------------------------------------------------

    @Test
    @DisplayName("a claim can be opened, accepted, coded and completed")
    void fullHandoverSucceeds() throws Exception {
        long claimId = openClaim();

        // --- the reporter accepts -------------------------------------
        var accepted = mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode claim = body(accepted);
        assertThat(claim.get("status").asText()).isEqualTo("accepted");
        assertThat(claim.get("canChat").asBoolean()).isTrue();
        // The found item is held by its reporter; the claimant is its owner.
        assertThat(claim.get("holderName").asText()).isEqualTo("Leila Haddad");
        assertThat(claim.get("ownerName").asText()).isEqualTo("Jonas Weber");

        // --- the code is issued to the owner only ---------------------
        var toHolder = mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", holder, null))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(body(toHolder).get("code").isNull())
                .as("the person holding the item must never be shown the code")
                .isTrue();

        var toOwner = mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", owner, null))
                .andExpect(status().isOk())
                .andReturn();
        String code = body(toOwner).get("code").asText();
        assertThat(code).matches("\\d{6}");

        // --- the holder enters it -------------------------------------
        var verified = mvc.perform(authedPost("/api/claims/" + claimId + "/verify-handover", holder,
                        Map.of("code", code)))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode done = body(verified);
        assertThat(done.get("status").asText()).isEqualTo("verified");
        assertThat(done.get("itemStatus").asText()).isEqualTo("returned");
        assertThat(done.get("verifiedAt").isNull()).isFalse();
    }

    @Test
    @DisplayName("completing a handover awards reputation to the finder")
    void handoverAwardsTrust() throws Exception {
        int before = body(mvc.perform(authedGet("/api/auth/me", holder)).andReturn())
                .get("trustScore").asInt();

        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null)).andExpect(status().isOk());
        String code = body(mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", owner, null))
                .andReturn()).get("code").asText();
        mvc.perform(authedPost("/api/claims/" + claimId + "/verify-handover", holder, Map.of("code", code)))
                .andExpect(status().isOk());

        int after = body(mvc.perform(authedGet("/api/auth/me", holder)).andReturn())
                .get("trustScore").asInt();

        assertThat(after).isGreaterThan(before);
    }

    // ------------------------------------------------------------------
    // Boundaries
    // ------------------------------------------------------------------

    @Test
    @DisplayName("only the reporter can accept a claim")
    void claimantCannotAcceptTheirOwnClaim() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", owner, null))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("an unrelated user cannot see or act on someone else's claim")
    void bystanderIsLockedOut() throws Exception {
        long claimId = openClaim();

        mvc.perform(authedGet("/api/claims/" + claimId, bystander)).andExpect(status().isForbidden());
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", bystander, null))
                .andExpect(status().isForbidden());
        mvc.perform(authedGet("/api/claims/" + claimId + "/messages", bystander))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("the owner cannot verify the code they were given")
    void ownerCannotVerifyTheirOwnCode() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null));
        String code = body(mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", owner, null))
                .andReturn()).get("code").asText();

        // Otherwise the code proves nothing: the owner could close the handover
        // from their sofa without ever meeting the person holding the item.
        mvc.perform(authedPost("/api/claims/" + claimId + "/verify-handover", owner, Map.of("code", code)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("you cannot claim your own report")
    void cannotClaimOwnItem() throws Exception {
        mvc.perform(authedPost("/api/claims", holder, Map.of("itemId", itemId, "message", PROOF)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("the same person cannot open two claims on one item")
    void duplicateClaimIsRejected() throws Exception {
        openClaim();
        mvc.perform(authedPost("/api/claims", owner, Map.of("itemId", itemId, "message", PROOF)))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("a claim needs a substantive description")
    void thinClaimIsRejected() throws Exception {
        mvc.perform(authedPost("/api/claims", owner, Map.of("itemId", itemId, "message", "mine")))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("no code can be issued before the claim is accepted")
    void codeRequiresAcceptance() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", owner, null))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("messaging is closed until the claim is accepted")
    void chatRequiresAcceptance() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/messages", owner,
                        Map.of("text", "Hello, when can we meet?")))
                .andExpect(status().isBadRequest());

        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null));

        mvc.perform(authedPost("/api/claims/" + claimId + "/messages", owner,
                        Map.of("text", "Hello, when can we meet?")))
                .andExpect(status().isCreated());
    }

    // ------------------------------------------------------------------
    // Code guessing
    // ------------------------------------------------------------------

    @Test
    @DisplayName("a wrong code is counted and the claim locks after five attempts")
    void bruteForceIsLockedOut() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null));
        mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", owner, null));

        // Six digits is 10^6 possibilities — trivially enumerable without a cap.
        for (int attempt = 1; attempt <= 4; attempt++) {
            mvc.perform(authedPost("/api/claims/" + claimId + "/verify-handover", holder,
                            Map.of("code", "000000")))
                    .andExpect(status().isBadRequest());
        }

        // The fifth failure escalates rather than silently allowing more guesses.
        mvc.perform(authedPost("/api/claims/" + claimId + "/verify-handover", holder,
                        Map.of("code", "000000")))
                .andExpect(status().isTooManyRequests());

        var claim = body(mvc.perform(authedGet("/api/claims/" + claimId, holder)).andReturn());
        assertThat(claim.get("status").asText()).isEqualTo("disputed");
        assertThat(claim.get("flagged").asBoolean()).isTrue();
    }

    @Test
    @DisplayName("a malformed code is rejected before it reaches the counter")
    void malformedCodeIsRejected() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null));
        mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", owner, null));

        mvc.perform(authedPost("/api/claims/" + claimId + "/verify-handover", holder,
                        Map.of("code", "abc")))
                .andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------------
    // Declining and releasing
    // ------------------------------------------------------------------

    @Test
    @DisplayName("declining a claim puts the item back on the feed")
    void decliningReleasesTheItem() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null));

        var itemWhileClaimed = body(mvc.perform(authedGet("/api/items/" + itemId, owner)).andReturn());
        assertThat(itemWhileClaimed.get("status").asText()).isEqualTo("claimed");

        // A declined claim must not strand the item as permanently unavailable.
        long second = claimId;
        mvc.perform(authedPost("/api/claims/" + second + "/cancel", owner, null))
                .andExpect(status().isOk());

        var itemAfter = body(mvc.perform(authedGet("/api/items/" + itemId, owner)).andReturn());
        assertThat(itemAfter.get("status").asText()).isEqualTo("active");
    }

    // ------------------------------------------------------------------
    // Disputes
    // ------------------------------------------------------------------

    @Test
    @DisplayName("either party can freeze a claim, and an administrator resolves it")
    void disputeFreezesAndResolves() throws Exception {
        long claimId = openClaim();
        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null));

        mvc.perform(authedPost("/api/claims/" + claimId + "/dispute", holder, Map.of(
                        "reason", "They could not tell me what was inside the bag when I asked.")))
                .andExpect(status().isOk());

        // Frozen: no code may be issued while administrators are reviewing.
        mvc.perform(authedPost("/api/claims/" + claimId + "/handover-code", owner, null))
                .andExpect(status().isBadRequest());

        Cookie admin = signIn("admin@demo.edu");
        var resolved = mvc.perform(authedPost("/api/admin/claims/" + claimId + "/resolve", admin, Map.of(
                        "decision", "reject",
                        "note", "The claimant could not describe the contents. Item returns to the pool.")))
                .andExpect(status().isOk())
                .andReturn();

        assertThat(body(resolved).get("status").asText()).isEqualTo("rejected");

        var itemAfter = body(mvc.perform(authedGet("/api/items/" + itemId, owner)).andReturn());
        assertThat(itemAfter.get("status").asText()).isEqualTo("active");
    }

    // ------------------------------------------------------------------
    // Privacy
    // ------------------------------------------------------------------

    @Test
    @DisplayName("contact details are withheld until a claim is accepted")
    void contactDetailsAreStaged() throws Exception {
        long claimId = openClaim();

        var pending = body(mvc.perform(authedGet("/api/claims/" + claimId, owner)).andReturn());
        assertThat(pending.get("reporterEmail").isNull())
                .as("a pending claim must not hand out the reporter's address")
                .isTrue();

        mvc.perform(authedPost("/api/claims/" + claimId + "/accept", holder, null));

        var accepted = body(mvc.perform(authedGet("/api/claims/" + claimId, owner)).andReturn());
        assertThat(accepted.get("reporterEmail").asText()).isEqualTo("leila@demo.edu");
    }

    @Test
    @DisplayName("the public feed does not expose reporter email addresses")
    void feedWithholdsEmails() throws Exception {
        var feed = body(mvc.perform(authedGet("/api/items?limit=5", bystander)).andReturn());
        for (JsonNode item : feed.get("items")) {
            assertThat(item.get("reporterEmail").isNull()).isTrue();
        }
    }
}
