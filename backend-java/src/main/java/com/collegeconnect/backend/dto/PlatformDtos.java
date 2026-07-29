package com.collegeconnect.backend.dto;

import com.collegeconnect.backend.model.AuditEvent;
import com.collegeconnect.backend.model.MatchSuggestion;
import com.collegeconnect.backend.model.Notification;
import com.collegeconnect.backend.model.User;

import java.time.Instant;
import java.util.List;

/** Notifications, matches, reputation, analytics and audit payloads. */
public final class PlatformDtos {

    private PlatformDtos() {
    }

    public record NotificationResponse(
            Long id,
            String type,
            String title,
            String body,
            String linkUrl,
            boolean read,
            Instant createdAt) {

        public static NotificationResponse from(Notification n) {
            return new NotificationResponse(
                    n.getId(),
                    n.getType().name().toLowerCase(),
                    n.getTitle(),
                    n.getBody(),
                    n.getLinkUrl(),
                    n.getReadAt() != null,
                    n.getCreatedAt());
        }
    }

    public record NotificationFeed(List<NotificationResponse> items, long unreadCount) {
    }

    /**
     * A suggested pairing, oriented for the viewer.
     *
     * <p>{@code yourItem} is whichever side the viewer reported and {@code otherItem}
     * is the candidate, so the client renders one layout regardless of direction.
     */
    public record MatchResponse(
            Long id,
            int score,
            String confidence,
            List<String> reasons,
            ItemDtos.ItemResponse yourItem,
            ItemDtos.ItemResponse otherItem,
            Instant createdAt) {

        public static String confidenceLabel(int score) {
            if (score >= 85) return "very likely";
            if (score >= 70) return "likely";
            if (score >= 55) return "possible";
            return "weak";
        }

        public static List<String> parseReasons(MatchSuggestion m) {
            if (m.getReasons() == null || m.getReasons().isBlank()) return List.of();
            return List.of(m.getReasons().split(","));
        }
    }

    public record LeaderboardEntry(
            int rank,
            Long userId,
            String name,
            String initials,
            String department,
            int trustScore,
            boolean isYou) {

        public static LeaderboardEntry of(int rank, User user, Long viewerId) {
            return new LeaderboardEntry(
                    rank,
                    user.getId(),
                    user.getName(),
                    user.initials(),
                    user.getDepartment() == null ? "Unassigned" : user.getDepartment(),
                    user.getTrustScore(),
                    user.getId().equals(viewerId));
        }
    }

    public record LeaderboardResponse(
            List<LeaderboardEntry> topMembers,
            List<CountEntry> byDepartment,
            LeaderboardEntry you) {
    }

    public record TrustEntry(int delta, String reason, Instant createdAt) {
    }

    public record CountEntry(String label, long count) {
    }

    /** Headline counters for the admin overview. */
    public record AdminStats(
            long totalItems,
            long lostItems,
            long foundItems,
            long returnedItems,
            long activeItems,
            long pendingClaims,
            long disputedClaims,
            long flaggedClaims,
            long unclaimedItems,
            long totalUsers,
            double returnRate,
            Double medianHoursToReturn) {
    }

    /**
     * The operational report a facilities team actually acts on: where losses
     * cluster, what goes missing, and how long recovery takes.
     */
    public record AnalyticsResponse(
            List<CountEntry> lossesByBuilding,
            List<CountEntry> itemsByCategory,
            List<CountEntry> itemsByStatus,
            List<TrendPoint> reportsOverTime,
            Double medianHoursToReturn,
            double returnRate,
            List<String> insights) {
    }

    public record TrendPoint(String date, long lost, long found, long returned) {
    }

    public record AuditEventResponse(
            Long id,
            String action,
            String actorEmail,
            String entityType,
            Long entityId,
            String detail,
            String ipAddress,
            Instant createdAt) {

        public static AuditEventResponse from(AuditEvent e) {
            return new AuditEventResponse(
                    e.getId(),
                    e.getAction(),
                    e.getActorEmail(),
                    e.getEntityType(),
                    e.getEntityId(),
                    e.getDetail(),
                    e.getIpAddress(),
                    e.getCreatedAt());
        }
    }

    /** Support assistant reply, with deep links to the screen that resolves the question. */
    public record SupportRequest(
            @jakarta.validation.constraints.NotBlank(message = "Type a question")
            @jakarta.validation.constraints.Size(max = 500) String message) {
    }

    public record SupportResponse(String reply, List<SupportAction> actions) {
    }

    public record SupportAction(String label, String href) {
    }
}
