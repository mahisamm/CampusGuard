package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

@Entity
@Table(name = "items", indexes = {
        @Index(name = "idx_items_org_status", columnList = "organization_id, status"),
        @Index(name = "idx_items_org_type", columnList = "organization_id, type"),
        @Index(name = "idx_items_created", columnList = "created_at"),
        @Index(name = "idx_items_reporter", columnList = "reported_by")
})
@Getter
@Setter
public class Item {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ItemType type;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private String category;

    /** Free-text detail ("second floor, by the printers"). Complements {@link #zone}. */
    @Column(nullable = false)
    private String location;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "zone_id")
    private Zone zone;

    /**
     * Image bytes live in their own table and stream through
     * {@code GET /api/attachments/{id}} — never inlined into list payloads.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "attachment_id")
    private Attachment attachment;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ItemStatus status = ItemStatus.ACTIVE;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reported_by", nullable = false)
    private User reportedBy;

    /**
     * Set when a staff member logs a walk-in item at the desk on behalf of someone
     * who is not a platform user. Null for ordinary self-service reports.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "logged_by_staff")
    private User loggedByStaff;

    /** Physical tag written on the item when it is stored at the desk. */
    @Column(name = "tag_code", length = 12)
    private String tagCode;

    /** When the user says the item was actually lost/found — may predate the report. */
    @Column(name = "occurred_at")
    private Instant occurredAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    /** Lowercased, punctuation-stripped title+description+category, for match scoring. */
    @Column(name = "search_text", nullable = false, columnDefinition = "TEXT")
    private String searchText = "";

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /** Effective incident time, falling back to the report time when unspecified. */
    public Instant effectiveOccurredAt() {
        return occurredAt != null ? occurredAt : createdAt;
    }
}
