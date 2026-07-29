package com.collegeconnect.backend.dto;

import com.collegeconnect.backend.model.Item;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class ItemDtos {

    private ItemDtos() {
    }

    public record CreateItemRequest(
            @NotNull(message = "Choose whether this item was lost or found")
            @Pattern(regexp = "lost|found", message = "Type must be lost or found")
            String type,

            @NotBlank(message = "Give the item a short title")
            @Size(min = 3, max = 80, message = "Title must be between 3 and 80 characters")
            String title,

            @NotBlank(message = "Describe the item so its owner can recognise it")
            @Size(min = 10, max = 1000, message = "Description must be between 10 and 1000 characters")
            String description,

            @NotBlank(message = "Pick a category")
            @Size(max = 60)
            String category,

            @NotBlank(message = "Say where this happened")
            @Size(min = 3, max = 160, message = "Location must be between 3 and 160 characters")
            String location,

            Long zoneId,

            Long attachmentId,

            /** When it was actually lost or found, if not right now. */
            Instant occurredAt) {
    }

    /**
     * Feed and detail payload.
     *
     * <p>{@code imageUrl} is a short reference to {@code /api/attachments/{id}}, not an
     * inlined data URI. The previous design embedded multi-megabyte base64 strings in
     * every list response, which is why the feed could not be paged usefully.
     */
    public record ItemResponse(
            Long id,
            String type,
            String title,
            String description,
            String category,
            String location,
            Long zoneId,
            String zoneLabel,
            String building,
            String imageUrl,
            String status,
            Long reportedBy,
            String reporterName,
            String reporterInitials,
            String reporterEmail,
            int reporterTrustScore,
            String tagCode,
            boolean loggedAtDesk,
            Instant occurredAt,
            Instant resolvedAt,
            Instant createdAt,
            long claimCount) {

        public static ItemResponse from(Item item, long claimCount, boolean includeContactEmail) {
            var reporter = item.getReportedBy();
            var zone = item.getZone();
            return new ItemResponse(
                    item.getId(),
                    item.getType().name().toLowerCase(),
                    item.getTitle(),
                    item.getDescription(),
                    item.getCategory(),
                    item.getLocation(),
                    zone != null ? zone.getId() : null,
                    zone != null ? zone.label() : null,
                    zone != null ? zone.getBuilding() : null,
                    item.getAttachment() != null ? "/api/attachments/" + item.getAttachment().getId() : null,
                    item.getStatus().name().toLowerCase(),
                    reporter.getId(),
                    reporter.getName(),
                    reporter.initials(),
                    // Contact address is withheld on the public feed and revealed only
                    // to the parties of an accepted claim, and to administrators.
                    includeContactEmail ? reporter.getEmail() : null,
                    reporter.getTrustScore(),
                    item.getTagCode(),
                    item.getLoggedByStaff() != null,
                    item.getOccurredAt(),
                    item.getResolvedAt(),
                    item.getCreatedAt(),
                    claimCount);
        }
    }

    public record UploadResponse(Long attachmentId, String url, int sizeBytes, String contentType) {
    }

    public record ZoneResponse(Long id, String building, String name, String label, boolean isDesk) {
    }

    /** Staff logging a walk-in item on behalf of someone who is not a platform user. */
    public record DeskLogRequest(
            @NotBlank @Size(min = 3, max = 80) String title,
            @NotBlank @Size(min = 10, max = 1000) String description,
            @NotBlank @Size(max = 60) String category,
            @NotBlank @Size(min = 3, max = 160) String location,
            Long zoneId,
            Long attachmentId,
            @Size(max = 80) String handedInBy,
            Instant occurredAt) {
    }
}
