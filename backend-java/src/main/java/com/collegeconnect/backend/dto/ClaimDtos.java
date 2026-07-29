package com.collegeconnect.backend.dto;

import com.collegeconnect.backend.model.Claim;
import com.collegeconnect.backend.model.ClaimMessage;
import com.collegeconnect.backend.model.ClaimStatus;
import com.collegeconnect.backend.model.ItemType;
import com.collegeconnect.backend.model.User;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class ClaimDtos {

    private ClaimDtos() {
    }

    public record CreateClaimRequest(
            @NotNull(message = "Missing item")
            Long itemId,

            @NotBlank(message = "Describe how you know this item is yours")
            @Size(min = 20, max = 1000,
                    message = "Give at least 20 characters of detail — the reporter uses this to verify you")
            String message) {
    }

    public record VerifyHandoverRequest(
            @NotBlank(message = "Enter the handover code")
            @Pattern(regexp = "\\d{6}", message = "The handover code is 6 digits")
            String code) {
    }

    public record SendMessageRequest(
            @NotBlank(message = "Type a message")
            @Size(max = 2000, message = "Message is too long")
            String text) {
    }

    public record DisputeRequest(
            @NotBlank(message = "Tell us what went wrong")
            @Size(min = 20, max = 1000, message = "Please give at least 20 characters of detail")
            String reason) {
    }

    public record ResolveDisputeRequest(
            @NotBlank @Pattern(regexp = "uphold|reject", message = "Decision must be uphold or reject")
            String decision,

            @NotBlank @Size(min = 10, max = 1000, message = "Record why this decision was made")
            String note) {
    }

    /**
     * A claim rendered for one specific viewer.
     *
     * <p>Every {@code can*} flag is computed here rather than re-derived in the
     * client. The previous UI guessed at the viewer's role by searching an unrelated
     * list, which broke as soon as a user was a reporter on one item and a claimant
     * on another — and it had no notion of who was actually holding the item.
     *
     * <p>{@code ownerName}/{@code holderName} exist so the interface can say
     * "ask Priya for her code" instead of "ask the other party", which is the
     * difference between an instruction and a puzzle.
     */
    public record ClaimResponse(
            Long id,
            Long itemId,
            String itemTitle,
            String itemType,
            String itemImageUrl,
            String itemStatus,

            Long claimerId,
            String claimerName,
            String claimerInitials,
            String claimerEmail,
            int claimerTrustScore,

            Long reporterId,
            String reporterName,
            String reporterInitials,
            String reporterEmail,

            String status,
            String statusLabel,
            String message,
            boolean flagged,
            String disputeReason,
            String resolutionNote,

            boolean hasLiveCode,
            Instant codeExpiresAt,
            int codeAttemptsRemaining,

            /** "reporter", "claimant" or "admin" — which side of the report. */
            String viewerRole,
            /** True when the viewer is the person the item belongs to. */
            boolean viewerIsOwner,
            /** True when the viewer is physically holding the item. */
            boolean viewerIsHolder,
            String ownerName,
            String holderName,

            boolean canAccept,
            boolean canReject,
            boolean canCancel,
            boolean canIssueCode,
            boolean canVerifyCode,
            boolean canChat,
            boolean canDispute,

            Instant createdAt,
            Instant verifiedAt,
            Instant closedAt) {

        public static ClaimResponse from(Claim claim, Long viewerId, boolean viewerIsAdmin, int maxAttempts) {
            var item = claim.getItem();
            var reporter = item.getReportedBy();
            var claimer = claim.getClaimer();
            ClaimStatus status = claim.getStatus();

            boolean isReporter = reporter.getId().equals(viewerId);
            boolean isClaimant = claimer.getId().equals(viewerId);
            boolean party = isReporter || isClaimant;

            // For a found report the reporter holds it and the claimant owns it;
            // for a lost report those roles are swapped.
            User owner = item.getType() == ItemType.FOUND ? claimer : reporter;
            User holder = item.getType() == ItemType.FOUND ? reporter : claimer;
            boolean viewerIsOwner = owner.getId().equals(viewerId);
            boolean viewerIsHolder = holder.getId().equals(viewerId);

            // Contact details are exchanged only once both sides are committed.
            boolean revealContacts = viewerIsAdmin
                    || (party && status != ClaimStatus.PENDING && status != ClaimStatus.REJECTED);

            boolean liveCode = claim.hasLiveOtp();

            return new ClaimResponse(
                    claim.getId(),
                    item.getId(),
                    item.getTitle(),
                    item.getType().name().toLowerCase(),
                    item.getAttachment() != null ? "/api/attachments/" + item.getAttachment().getId() : null,
                    item.getStatus().name().toLowerCase(),

                    claimer.getId(),
                    claimer.getName(),
                    claimer.initials(),
                    revealContacts ? claimer.getEmail() : null,
                    claimer.getTrustScore(),

                    reporter.getId(),
                    reporter.getName(),
                    reporter.initials(),
                    revealContacts ? reporter.getEmail() : null,

                    status.name().toLowerCase(),
                    label(status),
                    claim.getMessage(),
                    Boolean.TRUE.equals(claim.getFlagged()),
                    claim.getDisputeReason(),
                    claim.getResolutionNote(),

                    liveCode,
                    claim.getOtpExpiresAt(),
                    Math.max(0, maxAttempts - claim.getOtpAttempts()),

                    isReporter ? "reporter" : isClaimant ? "claimant" : "admin",
                    viewerIsOwner,
                    viewerIsHolder,
                    owner.getName(),
                    holder.getName(),

                    isReporter && status == ClaimStatus.PENDING,
                    isReporter && status == ClaimStatus.PENDING,
                    isClaimant && (status == ClaimStatus.PENDING || status == ClaimStatus.ACCEPTED),
                    // Either party may start the handover; only the owner sees the code.
                    party && (status == ClaimStatus.ACCEPTED
                            || (status == ClaimStatus.AWAITING_HANDOVER && !liveCode)),
                    viewerIsHolder && status == ClaimStatus.AWAITING_HANDOVER && liveCode,
                    party && status.allowsChat(),
                    party && !status.isTerminal() && status != ClaimStatus.DISPUTED,

                    claim.getCreatedAt(),
                    claim.getVerifiedAt(),
                    claim.getClosedAt());
        }

        private static String label(ClaimStatus status) {
            return switch (status) {
                case PENDING -> "Awaiting review";
                case ACCEPTED -> "Accepted — arrange handover";
                case AWAITING_HANDOVER -> "Handover in progress";
                case VERIFIED -> "Returned";
                case REJECTED -> "Declined";
                case CANCELLED -> "Withdrawn";
                case DISPUTED -> "Under review";
            };
        }
    }

    /**
     * Handover code, returned exactly once at issue time.
     *
     * <p>{@code code} is populated only when the caller is the owner; everyone else
     * receives the instruction without the secret.
     */
    public record HandoverCodeResponse(
            String code,
            Instant expiresAt,
            String message) {
    }

    public record ClaimMessageResponse(
            Long id,
            Long claimId,
            Long senderId,
            String senderName,
            String senderInitials,
            String text,
            boolean systemMessage,
            Instant createdAt) {

        public static ClaimMessageResponse from(ClaimMessage msg) {
            var sender = msg.getSender();
            return new ClaimMessageResponse(
                    msg.getId(),
                    msg.getClaim().getId(),
                    sender.getId(),
                    sender.getName(),
                    sender.initials(),
                    msg.getText(),
                    Boolean.TRUE.equals(msg.getSystemMessage()),
                    msg.getCreatedAt());
        }
    }

    /**
     * The Activity screen.
     *
     * <p>Claims are split by direction: things the user is chasing, and things people
     * want from them. Merging the two into one list is what made the previous
     * Activity page unreadable and hid the accept button that the flow depended on.
     */
    public record MyActivityResponse(
            List<ItemDtos.ItemResponse> reportedItems,
            List<ClaimResponse> claimsIMade,
            List<ClaimResponse> claimsOnMyItems) {
    }
}
