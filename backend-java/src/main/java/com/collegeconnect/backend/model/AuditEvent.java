package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * Append-only record of every consequential action.
 *
 * <p>When two students both insist an item is theirs, this table is the evidence
 * an administrator adjudicates from. Nothing in the application updates or deletes
 * these rows.
 */
@Entity
@Table(name = "audit_events", indexes = {
        @Index(name = "idx_audit_org_created", columnList = "organization_id, created_at"),
        @Index(name = "idx_audit_entity", columnList = "entity_type, entity_id")
})
@Getter
@Setter
public class AuditEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "organization_id")
    private Long organizationId;

    /** Null for unauthenticated events such as a failed login. */
    @Column(name = "actor_user_id")
    private Long actorUserId;

    @Column(name = "actor_email")
    private String actorEmail;

    /** Dotted action key, e.g. {@code claim.otp.verify_failed}. */
    @Column(nullable = false, length = 64)
    private String action;

    @Column(name = "entity_type", length = 32)
    private String entityType;

    @Column(name = "entity_id")
    private Long entityId;

    /** Human-readable summary; kept free of secrets and OTP plaintext. */
    @Column(columnDefinition = "TEXT")
    private String detail;

    @Column(name = "ip_address", length = 45)
    private String ipAddress;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
