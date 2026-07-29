package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * Append-only reputation ledger.
 *
 * <p>{@code User.trustScore} is a cached running total; this table is the source of
 * truth, so a score can always be explained ("+25 for returning a laptop") and
 * recomputed if the cache drifts.
 */
@Entity
@Table(name = "trust_ledger",
        indexes = @Index(name = "idx_trust_user", columnList = "user_id, created_at"))
@Getter
@Setter
public class TrustLedger {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false)
    private Integer delta;

    @Column(nullable = false)
    private String reason;

    @Column(name = "ref_type", length = 32)
    private String refType;

    @Column(name = "ref_id")
    private Long refId;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
