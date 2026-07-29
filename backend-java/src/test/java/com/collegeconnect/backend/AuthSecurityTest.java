package com.collegeconnect.backend;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Authentication and authorisation boundaries.
 *
 * Every test here corresponds to a defect that was live in the previous version.
 */
@DisplayName("Authentication and access control")
class AuthSecurityTest extends ApiTestBase {

    // ------------------------------------------------------------------
    // Privilege escalation
    // ------------------------------------------------------------------

    @Test
    @DisplayName("registration cannot grant itself an admin role")
    void registrationCannotSelfElevate() throws Exception {
        // The previous implementation read `role` from this body and set the admin
        // flag from it, so this exact request minted a moderator account with access
        // to every transaction log on the platform.
        var result = mvc.perform(post("/api/auth/register")
                        .contentType("application/json")
                        .with(csrf())
                        .content(json.writeValueAsString(Map.of(
                                "name", "Mallory Escalation",
                                "email", "mallory@demo.edu",
                                "password", "password123456",
                                "role", "admin"))))
                .andReturn();

        // Rejected outright by validation: only student|faculty are accepted values.
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
    }

    @Test
    @DisplayName("a student cannot reach the admin API")
    void studentCannotReachAdminApi() throws Exception {
        Cookie student = signIn("priya@demo.edu");

        mvc.perform(get("/api/admin/stats").cookie(student)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/audit").cookie(student)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/members").cookie(student)).andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/claims/1/flag").cookie(student).with(csrf()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("a student cannot reach the front-desk API")
    void studentCannotReachDeskApi() throws Exception {
        Cookie student = signIn("priya@demo.edu");
        mvc.perform(get("/api/desk/items").cookie(student)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("an administrator can reach the admin API")
    void adminCanReachAdminApi() throws Exception {
        Cookie admin = signIn("admin@demo.edu");
        mvc.perform(get("/api/admin/stats").cookie(admin)).andExpect(status().isOk());
    }

    // ------------------------------------------------------------------
    // Campus email gate
    // ------------------------------------------------------------------

    @Test
    @DisplayName("an address that merely contains 'edu' is not a campus address")
    void lookalikeDomainIsRejected() throws Exception {
        // The old check was `domain.contains("edu")`, which this satisfies.
        var result = mvc.perform(get("/api/organizations/lookup").param("email", "attacker@educated.com"))
                .andExpect(status().isOk())
                .andReturn();

        assertThat(body(result).get("recognised").asBoolean()).isFalse();

        mvc.perform(post("/api/auth/register")
                        .contentType("application/json")
                        .with(csrf())
                        .content(json.writeValueAsString(Map.of(
                                "name", "Mallory",
                                "email", "attacker@educated.com",
                                "password", "password123456",
                                "role", "student"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("a registered campus domain is recognised")
    void registeredDomainIsRecognised() throws Exception {
        var result = mvc.perform(get("/api/organizations/lookup").param("email", "someone@demo.edu"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode payload = body(result);
        assertThat(payload.get("recognised").asBoolean()).isTrue();
        assertThat(payload.get("organizationName").asText()).isEqualTo("Demo University");
    }

    // ------------------------------------------------------------------
    // Sessions
    // ------------------------------------------------------------------

    @Test
    @DisplayName("the session cookie is HttpOnly, so script cannot read it")
    void sessionCookieIsHttpOnly() throws Exception {
        Cookie session = signIn("priya@demo.edu");
        assertThat(session.isHttpOnly()).isTrue();
        assertThat(session.getPath()).isEqualTo("/");
    }

    @Test
    @DisplayName("unauthenticated requests to protected endpoints are refused")
    void anonymousIsRefused() throws Exception {
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/items")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/claims/my")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/notifications")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("wrong credentials do not reveal whether the account exists")
    void failedSignInIsIndistinguishable() throws Exception {
        var noSuchUser = mvc.perform(post("/api/auth/login")
                        .contentType("application/json").with(csrf())
                        .content(json.writeValueAsString(
                                Map.of("email", "nobody@demo.edu", "password", "wrongpassword"))))
                .andExpect(status().isUnauthorized())
                .andReturn();

        var wrongPassword = mvc.perform(post("/api/auth/login")
                        .contentType("application/json").with(csrf())
                        .content(json.writeValueAsString(
                                Map.of("email", "priya@demo.edu", "password", "wrongpassword"))))
                .andExpect(status().isUnauthorized())
                .andReturn();

        assertThat(body(noSuchUser).get("error").asText())
                .isEqualTo(body(wrongPassword).get("error").asText());
    }

    @Test
    @DisplayName("signing out clears the session cookie")
    void signOutClearsCookie() throws Exception {
        Cookie session = signIn("priya@demo.edu");

        var result = mvc.perform(post("/api/auth/logout").cookie(session).with(csrf()))
                .andExpect(status().isOk())
                .andReturn();

        Cookie cleared = result.getResponse().getCookie("cg_session");
        assertThat(cleared).isNotNull();
        // Max-age zero is what actually removes it; omitting the header would
        // leave the original cookie live for its full week.
        assertThat(cleared.getMaxAge()).isZero();
    }

    // ------------------------------------------------------------------
    // Health and public surface
    // ------------------------------------------------------------------

    @Test
    @DisplayName("both health paths respond without authentication")
    void healthIsPublicUnderBothNames() throws Exception {
        // The deployment probe used /healthz while security permitted /health,
        // so the platform health check failed against a protected route.
        mvc.perform(get("/api/health")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"));
        mvc.perform(get("/api/healthz")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"));
    }

    // ------------------------------------------------------------------
    // Validation
    // ------------------------------------------------------------------

    @Test
    @DisplayName("validation failures name the offending field")
    void validationErrorsAreFieldAccurate() throws Exception {
        var result = mvc.perform(post("/api/auth/register")
                        .contentType("application/json").with(csrf())
                        .content(json.writeValueAsString(Map.of(
                                "name", "A",
                                "email", "not-an-email",
                                "password", "short",
                                "role", "student"))))
                .andExpect(status().isBadRequest())
                .andReturn();

        JsonNode fields = body(result).get("fields");
        assertThat(fields.has("email")).isTrue();
        assertThat(fields.has("password")).isTrue();
        assertThat(fields.has("name")).isTrue();
    }
}
