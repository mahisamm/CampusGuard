package com.collegeconnect.backend.service;

import com.collegeconnect.backend.config.AppProperties;
import com.collegeconnect.backend.dto.ClaimDtos.*;
import com.collegeconnect.backend.dto.ItemDtos.ItemResponse;
import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.*;
import com.collegeconnect.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * The claim lifecycle and the secure handover.
 *
 * <h2>Who holds the item, and who owns it</h2>
 * These are not the same person, and which is which depends on the report type:
 * <ul>
 *   <li><b>Found item</b> — the reporter picked it up and holds it; the claimant is
 *       the owner trying to get it back.</li>
 *   <li><b>Lost item</b> — the reporter is the owner; the claimant is the finder who
 *       now holds it.</li>
 * </ul>
 *
 * <p>The handover code therefore goes to the <em>owner</em>, and the <em>holder</em>
 * types it in to release the item. That ordering is what makes the code meaningful:
 * only the person who controls the owner's verified account could have received it,
 * so entering it successfully proves the holder physically met the right person.
 *
 * <p>Codes are stored as SHA-256, expire, are single-use, and lock the claim after a
 * small number of wrong guesses — without which six digits is a few seconds of
 * brute force.
 */
@Service
public class ClaimService {

    private final ClaimRepository claimRepository;
    private final ClaimMessageRepository messageRepository;
    private final ItemRepository itemRepository;
    private final UserRepository userRepository;
    private final MatchSuggestionRepository matchRepository;
    private final NotificationService notificationService;
    private final TrustService trustService;
    private final AuditService auditService;
    private final CodeGenerator codeGenerator;
    private final AttemptRecorder attemptRecorder;
    private final AppProperties props;

    public ClaimService(ClaimRepository claimRepository,
                        ClaimMessageRepository messageRepository,
                        ItemRepository itemRepository,
                        UserRepository userRepository,
                        MatchSuggestionRepository matchRepository,
                        NotificationService notificationService,
                        TrustService trustService,
                        AuditService auditService,
                        CodeGenerator codeGenerator,
                        AttemptRecorder attemptRecorder,
                        AppProperties props) {
        this.claimRepository = claimRepository;
        this.messageRepository = messageRepository;
        this.itemRepository = itemRepository;
        this.userRepository = userRepository;
        this.matchRepository = matchRepository;
        this.notificationService = notificationService;
        this.trustService = trustService;
        this.auditService = auditService;
        this.codeGenerator = codeGenerator;
        this.attemptRecorder = attemptRecorder;
        this.props = props;
    }

    // ------------------------------------------------------------------
    // Roles
    // ------------------------------------------------------------------

    /** The person the item belongs to. Receives the handover code. */
    static User ownerOf(Claim claim) {
        return claim.getItem().getType() == ItemType.FOUND
                ? claim.getClaimer()
                : claim.getItem().getReportedBy();
    }

    /** The person physically holding the item. Enters the handover code. */
    static User holderOf(Claim claim) {
        return claim.getItem().getType() == ItemType.FOUND
                ? claim.getItem().getReportedBy()
                : claim.getClaimer();
    }

    // ------------------------------------------------------------------
    // Creating
    // ------------------------------------------------------------------

    @Transactional
    public ClaimResponse create(CreateClaimRequest request, User claimer) {
        Item item = itemRepository.findWithDetailsById(request.itemId())
                .orElseThrow(() -> ApiException.notFound("Item"));

        if (!item.getOrganization().getId().equals(claimer.getOrganization().getId())) {
            throw ApiException.notFound("Item");
        }
        if (item.getReportedBy().getId().equals(claimer.getId())) {
            throw ApiException.badRequest("This is your own report — you cannot claim it.");
        }
        if (!item.getStatus().acceptsClaims()) {
            throw ApiException.conflict(item.getStatus() == ItemStatus.CLAIMED
                    ? "Someone is already collecting this item."
                    : "This item is no longer available.");
        }
        boolean alreadyClaiming = claimRepository.existsByItemIdAndClaimerIdAndStatusIn(
                item.getId(), claimer.getId(),
                List.of(ClaimStatus.PENDING, ClaimStatus.ACCEPTED,
                        ClaimStatus.AWAITING_HANDOVER, ClaimStatus.DISPUTED));
        if (alreadyClaiming) {
            throw ApiException.conflict("You already have an open claim on this item.");
        }

        Claim claim = new Claim();
        claim.setOrganization(item.getOrganization());
        claim.setItem(item);
        claim.setClaimer(claimer);
        claim.setMessage(request.message().trim());
        claim.setStatus(ClaimStatus.PENDING);
        claim = claimRepository.save(claim);

        // The item stays open. Several people may believe an item is theirs, and the
        // reporter should be able to compare their accounts before choosing one.
        notificationService.notify(item.getReportedBy(), NotificationType.CLAIM_RECEIVED,
                "New claim on “" + item.getTitle() + "”",
                claimer.getName() + " says this item is theirs. Review their description and decide.",
                "/claim/" + claim.getId(), true);

        auditService.record(claimer, "claim.created", AuditService.ENTITY_CLAIM, claim.getId(),
                "Claim on item " + item.getId() + " (" + item.getTitle() + ")");

        return toResponse(claim, claimer);
    }

    // ------------------------------------------------------------------
    // Reporter decisions
    // ------------------------------------------------------------------

    @Transactional
    public ClaimResponse accept(Long claimId, User actor) {
        Claim claim = requireParty(claimId, actor);
        requireReporter(claim, actor, "accept claims");
        requireStatus(claim, ClaimStatus.PENDING, "Only a pending claim can be accepted.");

        // Locked read: two pending claims on the same item accepted at the same
        // instant would otherwise both pass their own PENDING check and both end
        // up ACCEPTED. The second transaction blocks here until the first commits,
        // then sees the item is no longer claimable and fails cleanly instead.
        Item item = itemRepository.findByIdForUpdate(claim.getItem().getId())
                .orElseThrow(() -> ApiException.notFound("Item"));
        if (!item.getStatus().acceptsClaims()) {
            throw ApiException.conflict("Someone already accepted a different claim on this item.");
        }

        claim.setStatus(ClaimStatus.ACCEPTED);
        claimRepository.save(claim);

        item.setStatus(ItemStatus.CLAIMED);
        itemRepository.save(item);

        // Accepting one claim settles the item, so competing claims are closed out
        // rather than left hanging with no explanation.
        for (Claim other : claimRepository.findByItemId(item.getId())) {
            if (other.getId().equals(claim.getId()) || other.getStatus() != ClaimStatus.PENDING) continue;
            other.setStatus(ClaimStatus.REJECTED);
            other.setClosedAt(Instant.now());
            claimRepository.save(other);
            notificationService.notify(other.getClaimer(), NotificationType.CLAIM_REJECTED,
                    "Claim closed on “" + item.getTitle() + "”",
                    "The reporter accepted a different claim for this item.",
                    "/activity");
        }

        systemMessage(claim, actor, "Claim accepted. You can now arrange the handover.");
        notificationService.notify(claim.getClaimer(), NotificationType.CLAIM_ACCEPTED,
                "Your claim was accepted",
                claim.getItem().getReportedBy().getName()
                        + " accepted your claim on “" + item.getTitle() + "”. Arrange a time and place to meet.",
                "/claim/" + claim.getId(), true);

        auditService.record(actor, "claim.accepted", AuditService.ENTITY_CLAIM, claim.getId(),
                "Accepted claim by " + claim.getClaimer().getEmail());

        return toResponse(claim, actor);
    }

    @Transactional
    public ClaimResponse reject(Long claimId, User actor) {
        Claim claim = requireParty(claimId, actor);
        requireReporter(claim, actor, "decline claims");
        requireStatus(claim, ClaimStatus.PENDING, "Only a pending claim can be declined.");

        claim.setStatus(ClaimStatus.REJECTED);
        claim.setClosedAt(Instant.now());
        claimRepository.save(claim);
        releaseItem(claim);

        notificationService.notify(claim.getClaimer(), NotificationType.CLAIM_REJECTED,
                "Your claim was declined",
                "The reporter of “" + claim.getItem().getTitle()
                        + "” did not recognise your description. If you believe this is a mistake, open a dispute.",
                "/activity", true);

        auditService.record(actor, "claim.rejected", AuditService.ENTITY_CLAIM, claim.getId(),
                "Declined claim by " + claim.getClaimer().getEmail());

        return toResponse(claim, actor);
    }

    @Transactional
    public ClaimResponse cancel(Long claimId, User actor) {
        Claim claim = requireParty(claimId, actor);
        if (!claim.getClaimer().getId().equals(actor.getId())) {
            throw ApiException.forbidden("Only the person who made this claim can withdraw it.");
        }
        if (claim.getStatus() != ClaimStatus.PENDING && claim.getStatus() != ClaimStatus.ACCEPTED) {
            throw ApiException.badRequest("This claim can no longer be withdrawn.");
        }

        claim.setStatus(ClaimStatus.CANCELLED);
        claim.setClosedAt(Instant.now());
        clearCode(claim);
        claimRepository.save(claim);
        releaseItem(claim);

        notificationService.notify(claim.getItem().getReportedBy(), NotificationType.CLAIM_REJECTED,
                "A claim was withdrawn",
                actor.getName() + " withdrew their claim on “" + claim.getItem().getTitle()
                        + "”. It is available again.",
                "/item/" + claim.getItem().getId());

        auditService.record(actor, "claim.cancelled", AuditService.ENTITY_CLAIM, claim.getId(), null);
        return toResponse(claim, actor);
    }

    // ------------------------------------------------------------------
    // Handover
    // ------------------------------------------------------------------

    /**
     * Issues a fresh handover code to the owner.
     *
     * <p>Either party may trigger this — whoever reaches the meeting point first —
     * but only the owner is ever shown the code. Re-issuing replaces any previous
     * code and resets the attempt counter, so an expired code is recoverable without
     * abandoning the claim.
     */
    @Transactional
    public HandoverCodeResponse issueHandoverCode(Long claimId, User actor) {
        Claim claim = requireParty(claimId, actor);

        if (claim.getStatus() != ClaimStatus.ACCEPTED && claim.getStatus() != ClaimStatus.AWAITING_HANDOVER) {
            throw ApiException.badRequest("The claim must be accepted before a handover code can be issued.");
        }

        String code = codeGenerator.numericCode(props.getOtp().getLength());
        Instant expiresAt = Instant.now().plus(props.getOtp().getHandoverTtl());

        claim.setOtpHash(codeGenerator.hash(code));
        claim.setOtpExpiresAt(expiresAt);
        claim.setOtpIssuedAt(Instant.now());
        claim.setOtpAttempts(0);
        claim.setStatus(ClaimStatus.AWAITING_HANDOVER);
        claimRepository.save(claim);

        User owner = ownerOf(claim);
        User holder = holderOf(claim);

        // Whoever pressed the button already has the answer in the response.
        // Pushing them a notification about their own action produces a second,
        // redundant toast that stacks on top of the panel they are reading.
        if (!owner.getId().equals(actor.getId())) {
            notificationService.notify(owner, NotificationType.OTP_ISSUED,
                    "Your handover code is ready",
                    "Show this code to " + holder.getName() + " when you collect “"
                            + claim.getItem().getTitle() + "”. It expires in "
                            + props.getOtp().getHandoverTtl().toMinutes() + " minutes.",
                    "/claim/" + claim.getId(), true);
        }

        if (!holder.getId().equals(actor.getId())) {
            notificationService.notify(holder, NotificationType.OTP_ISSUED,
                    "Handover ready for “" + claim.getItem().getTitle() + "”",
                    "Ask " + owner.getName()
                            + " for their 6-digit code when you meet, then enter it to complete the return.",
                    "/claim/" + claim.getId());
        }

        systemMessage(claim, actor,
                "Handover code issued to " + owner.getName() + ". "
                        + holder.getName() + " enters it to complete the return.");

        auditService.record(actor, "claim.code_issued", AuditService.ENTITY_CLAIM, claim.getId(),
                "Code issued to " + owner.getEmail() + ", expires " + expiresAt);

        // The plaintext is returned here and never persisted. Only the owner's own
        // request can reach this value.
        boolean actorIsOwner = owner.getId().equals(actor.getId());
        return new HandoverCodeResponse(
                actorIsOwner ? code : null,
                expiresAt,
                actorIsOwner
                        ? "Show this code to " + holder.getName() + " at the handover."
                        : "A code has been sent to " + owner.getName() + ". Ask them for it when you meet.");
    }

    /** Lets the owner re-read a live code without minting a new one. */
    @Transactional
    public HandoverCodeResponse resendHandoverCode(Long claimId, User actor) {
        Claim claim = requireParty(claimId, actor);
        User owner = ownerOf(claim);
        if (!owner.getId().equals(actor.getId())) {
            throw ApiException.forbidden("Only the owner of the item receives the handover code.");
        }
        // The stored value is a hash, so an existing code genuinely cannot be
        // recovered — the only honest option is to issue a new one.
        return issueHandoverCode(claimId, actor);
    }

    /**
     * The holder enters the code the owner showed them.
     *
     * <p>Every failure is audited and counted. Exhausting the attempts freezes the
     * claim into a dispute rather than silently allowing another five guesses.
     */
    @Transactional
    public ClaimResponse verifyHandover(Long claimId, VerifyHandoverRequest request, User actor) {
        Claim claim = requireParty(claimId, actor);
        User holder = holderOf(claim);
        User owner = ownerOf(claim);

        if (!holder.getId().equals(actor.getId())) {
            throw ApiException.forbidden(
                    "Only " + holder.getName() + ", who is holding the item, can enter the handover code.");
        }
        if (claim.getStatus() == ClaimStatus.VERIFIED) {
            throw ApiException.conflict("This handover is already complete.");
        }
        if (claim.getStatus() == ClaimStatus.DISPUTED) {
            throw ApiException.badRequest("This claim is under review by administrators.");
        }
        if (claim.getStatus() != ClaimStatus.AWAITING_HANDOVER || claim.getOtpHash() == null) {
            throw ApiException.badRequest("No handover code has been issued yet.");
        }
        if (claim.otpExpired()) {
            throw ApiException.badRequest("That code has expired. Ask for a new one to be issued.");
        }

        int maxAttempts = props.getOtp().getHandoverMaxAttempts();
        if (claim.getOtpAttempts() >= maxAttempts) {
            throw ApiException.tooManyRequests(
                    "Too many incorrect codes. This claim has been referred to administrators.");
        }

        if (!codeGenerator.matches(request.code(), claim.getOtpHash())) {
            // Committed in its own transaction: the exception thrown below would
            // otherwise roll the increment back and the lockout would never fire.
            int attempts = attemptRecorder.recordHandoverFailure(claim.getId(), maxAttempts);
            int remaining = maxAttempts - attempts;

            if (remaining <= 0) {
                notifyAdmins(claim, "Handover code failed " + maxAttempts + " times");
                auditService.record(actor, "claim.code_lockout", AuditService.ENTITY_CLAIM, claim.getId(),
                        "Locked after " + maxAttempts + " failed attempts");
                throw ApiException.tooManyRequests(
                        "That code was wrong too many times. Administrators have been notified and will review this claim.");
            }

            auditService.record(actor, "claim.code_failed", AuditService.ENTITY_CLAIM, claim.getId(),
                    "Incorrect code, " + remaining + " attempts remaining");
            throw ApiException.badRequest(
                    "That code is not right. " + remaining + " attempt" + (remaining == 1 ? "" : "s") + " left.");
        }

        // --- success -------------------------------------------------------
        Instant now = Instant.now();
        claim.setStatus(ClaimStatus.VERIFIED);
        claim.setVerifiedAt(now);
        claim.setClosedAt(now);
        clearCode(claim);
        claimRepository.save(claim);

        Item item = claim.getItem();
        item.setStatus(ItemStatus.RETURNED);
        item.setResolvedAt(now);
        itemRepository.save(item);

        matchRepository.deleteByLostItemIdOrFoundItemId(item.getId(), item.getId());

        User finder = item.getType() == ItemType.FOUND ? item.getReportedBy() : claim.getClaimer();
        trustService.award(finder, TrustService.POINTS_ITEM_RETURNED_BY_FINDER,
                "Returned “" + item.getTitle() + "” to its owner",
                AuditService.ENTITY_CLAIM, claim.getId());
        trustService.award(owner, TrustService.POINTS_CLAIM_COMPLETED,
                "Completed a handover", AuditService.ENTITY_CLAIM, claim.getId());

        systemMessage(claim, actor, "Handover complete. This item is now marked as returned.");

        notificationService.notify(owner, NotificationType.HANDOVER_COMPLETE,
                "“" + item.getTitle() + "” is back with you",
                "The handover was verified. Thanks for closing the loop.",
                "/activity");
        notificationService.notify(holder, NotificationType.HANDOVER_COMPLETE,
                "Handover complete",
                "“" + item.getTitle() + "” has been returned to " + owner.getName() + ". Thank you.",
                "/activity");

        auditService.record(actor, "claim.verified", AuditService.ENTITY_CLAIM, claim.getId(),
                "Handover verified; item " + item.getId() + " marked returned");

        return toResponse(claim, actor);
    }

    // ------------------------------------------------------------------
    // Disputes
    // ------------------------------------------------------------------

    @Transactional
    public ClaimResponse openDispute(Long claimId, DisputeRequest request, User actor) {
        Claim claim = requireParty(claimId, actor);
        if (claim.getStatus() == ClaimStatus.DISPUTED) {
            throw ApiException.conflict("This claim is already under review.");
        }
        if (claim.getStatus() == ClaimStatus.VERIFIED) {
            throw ApiException.badRequest("This handover is already complete. Contact the lost-and-found desk.");
        }

        claim.setStatus(ClaimStatus.DISPUTED);
        claim.setDisputeReason(request.reason().trim());
        claim.setDisputeOpenedAt(Instant.now());
        claim.setFlagged(true);
        clearCode(claim);
        claimRepository.save(claim);

        systemMessage(claim, actor, actor.getName() + " referred this claim to administrators.");
        notifyAdmins(claim, "Dispute opened by " + actor.getName());

        User other = claim.getClaimer().getId().equals(actor.getId())
                ? claim.getItem().getReportedBy() : claim.getClaimer();
        notificationService.notify(other, NotificationType.DISPUTE_OPENED,
                "A claim you are part of is under review",
                "Administrators will look at “" + claim.getItem().getTitle() + "” and get in touch.",
                "/claim/" + claim.getId(), true);

        auditService.record(actor, "claim.disputed", AuditService.ENTITY_CLAIM, claim.getId(),
                request.reason());

        return toResponse(claim, actor);
    }

    /**
     * Administrator adjudication.
     *
     * <p>Upholding completes the return without a code, because by this point the
     * decision rests on evidence rather than on the two parties meeting.
     */
    @Transactional
    public ClaimResponse resolveDispute(Long claimId, ResolveDisputeRequest request, User admin) {
        Claim claim = claimRepository.findWithDetailsById(claimId)
                .orElseThrow(() -> ApiException.notFound("Claim"));
        if (!claim.getOrganization().getId().equals(admin.getOrganization().getId())) {
            throw ApiException.notFound("Claim");
        }
        if (claim.getStatus() != ClaimStatus.DISPUTED) {
            throw ApiException.badRequest("This claim is not under review.");
        }

        boolean uphold = "uphold".equalsIgnoreCase(request.decision());
        Instant now = Instant.now();
        claim.setResolutionNote(request.note().trim());
        claim.setFlagged(false);
        claim.setClosedAt(now);

        Item item = claim.getItem();
        if (uphold) {
            claim.setStatus(ClaimStatus.VERIFIED);
            claim.setVerifiedAt(now);
            item.setStatus(ItemStatus.RETURNED);
            item.setResolvedAt(now);
        } else {
            claim.setStatus(ClaimStatus.REJECTED);
            item.setStatus(ItemStatus.ACTIVE);
        }
        claimRepository.save(claim);
        itemRepository.save(item);

        String outcome = uphold
                ? "Administrators upheld this claim. The item is recorded as returned."
                : "Administrators declined this claim. The item is available again.";
        systemMessage(claim, admin, outcome);

        for (User party : List.of(claim.getClaimer(), item.getReportedBy())) {
            notificationService.notify(party, NotificationType.DISPUTE_RESOLVED,
                    "Review complete for “" + item.getTitle() + "”",
                    outcome + " " + request.note(),
                    "/claim/" + claim.getId(), true);
        }

        auditService.record(admin, "claim.dispute_resolved", AuditService.ENTITY_CLAIM, claim.getId(),
                (uphold ? "UPHELD" : "REJECTED") + " — " + request.note());

        return toResponse(claim, admin);
    }

    // ------------------------------------------------------------------
    // Messaging
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<ClaimMessageResponse> messages(Long claimId, User actor) {
        requireParty(claimId, actor);
        return messageRepository.findByClaimIdOrderByCreatedAtAsc(claimId).stream()
                .map(ClaimMessageResponse::from)
                .toList();
    }

    @Transactional
    public ClaimMessageResponse sendMessage(Long claimId, SendMessageRequest request, User actor) {
        Claim claim = requireParty(claimId, actor);
        if (!claim.getStatus().allowsChat()) {
            throw ApiException.badRequest(claim.getStatus() == ClaimStatus.PENDING
                    ? "Messaging opens once the reporter accepts your claim."
                    : "This conversation is closed.");
        }

        ClaimMessage message = new ClaimMessage();
        message.setClaim(claim);
        message.setSender(actor);
        message.setText(request.text().trim());
        messageRepository.save(message);

        ClaimMessageResponse dto = ClaimMessageResponse.from(message);
        notificationService.pushClaimEvent(claimId, "message", dto);

        User other = claim.getClaimer().getId().equals(actor.getId())
                ? claim.getItem().getReportedBy() : claim.getClaimer();
        notificationService.notify(other, NotificationType.MESSAGE_RECEIVED,
                "Message from " + actor.getName(),
                request.text().length() > 120 ? request.text().substring(0, 117) + "…" : request.text(),
                "/claim/" + claimId);

        return dto;
    }

    // ------------------------------------------------------------------
    // Reading
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public ClaimResponse get(Long claimId, User actor) {
        Claim claim = actor.isAdmin()
                ? claimRepository.findWithDetailsById(claimId).orElseThrow(() -> ApiException.notFound("Claim"))
                : requireParty(claimId, actor);
        return toResponse(claim, actor);
    }

    @Transactional(readOnly = true)
    public MyActivityResponse myActivity(User user, List<ItemResponse> reportedItems) {
        List<Claim> all = claimRepository.findAllForUser(user.getId());
        List<ClaimResponse> mine = new ArrayList<>();
        List<ClaimResponse> onMyItems = new ArrayList<>();

        for (Claim claim : all) {
            ClaimResponse dto = toResponse(claim, user);
            if (claim.getClaimer().getId().equals(user.getId())) {
                mine.add(dto);
            } else {
                onMyItems.add(dto);
            }
        }
        return new MyActivityResponse(reportedItems, mine, onMyItems);
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    ClaimResponse toResponse(Claim claim, User viewer) {
        return ClaimResponse.from(claim, viewer.getId(), viewer.isAdmin(),
                props.getOtp().getHandoverMaxAttempts());
    }

    private Claim requireParty(Long claimId, User actor) {
        Claim claim = claimRepository.findWithDetailsById(claimId)
                .orElseThrow(() -> ApiException.notFound("Claim"));
        if (!claim.getOrganization().getId().equals(actor.getOrganization().getId())) {
            throw ApiException.notFound("Claim");
        }
        boolean party = claim.getClaimer().getId().equals(actor.getId())
                || claim.getItem().getReportedBy().getId().equals(actor.getId());
        if (!party && !actor.isAdmin()) {
            throw ApiException.forbidden("This claim is not yours.");
        }
        return claim;
    }

    private void requireReporter(Claim claim, User actor, String action) {
        if (!claim.getItem().getReportedBy().getId().equals(actor.getId())) {
            throw ApiException.forbidden("Only the person who reported this item can " + action + ".");
        }
    }

    private void requireStatus(Claim claim, ClaimStatus expected, String message) {
        if (claim.getStatus() != expected) {
            throw ApiException.badRequest(message);
        }
    }

    /** Returns the item to the pool when a claim closes without a handover. */
    private void releaseItem(Claim claim) {
        Item item = claim.getItem();
        if (item.getStatus() == ItemStatus.CLAIMED) {
            item.setStatus(ItemStatus.ACTIVE);
            itemRepository.save(item);
        }
    }

    private void clearCode(Claim claim) {
        claim.setOtpHash(null);
        claim.setOtpExpiresAt(null);
        claim.setOtpAttempts(0);
    }

    private void systemMessage(Claim claim, User actor, String text) {
        ClaimMessage message = new ClaimMessage();
        message.setClaim(claim);
        message.setSender(actor);
        message.setText(text);
        message.setSystemMessage(true);
        messageRepository.save(message);
        notificationService.pushClaimEvent(claim.getId(), "message", ClaimMessageResponse.from(message));
    }

    private void notifyAdmins(Claim claim, String summary) {
        List<User> admins = userRepository.findByOrganizationIdAndRole(
                claim.getOrganization().getId(), Role.ADMIN);
        for (User admin : admins) {
            notificationService.notify(admin, NotificationType.DISPUTE_OPENED,
                    "Claim needs review",
                    summary + " — “" + claim.getItem().getTitle() + "”",
                    "/admin/disputes");
        }
    }

    /** Normalises a status string from a query parameter. */
    static ClaimStatus parseStatus(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return ClaimStatus.valueOf(value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("Unknown claim status: " + value);
        }
    }
}
