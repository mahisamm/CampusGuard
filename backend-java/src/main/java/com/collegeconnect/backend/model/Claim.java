package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

@Entity
@Table(name = "claims", indexes = {
        @Index(name = "idx_claims_item", columnList = "item_id"),
        @Index(name = "idx_claims_claimer", columnList = "claimer_id"),
        @Index(name = "idx_claims_org_status", columnList = "organization_id, status")
})
@Getter
@Setter
public class Claim {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "claimer_id", nullable = false)
    private User claimer;

    /** The claimant's proof-of-ownership statement. */
    @Column(nullable = false, columnDefinition = "TEXT")
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private ClaimStatus status = ClaimStatus.PENDING;

    /**
     * SHA-256 of the handover code. The plaintext is returned to the reporter exactly
     * once, at issue time, and never persisted — a database leak cannot be replayed
     * into a fraudulent handover.
     */
    @Column(name = "otp_hash", length = 64)
    private String otpHash;

    @Column(name = "otp_expires_at")
    private Instant otpExpiresAt;

    @Column(name = "otp_attempts", nullable = false)
    private Integer otpAttempts = 0;

    @Column(name = "otp_issued_at")
    private Instant otpIssuedAt;

    @Column(nullable = false)
    private Boolean flagged = false;

    /** Reason supplied when either party escalated to administrators. */
    @Column(name = "dispute_reason", columnDefinition = "TEXT")
    private String disputeReason;

    @Column(name = "dispute_opened_at")
    private Instant disputeOpenedAt;

    @Column(name = "resolution_note", columnDefinition = "TEXT")
    private String resolutionNote;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    public boolean hasLiveOtp() {
        return otpHash != null && otpExpiresAt != null && otpExpiresAt.isAfter(Instant.now());
    }

    public boolean otpExpired() {
        return otpHash != null && otpExpiresAt != null && !otpExpiresAt.isAfter(Instant.now());
    }
}
