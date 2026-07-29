package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * A scored pairing between a lost report and a found report.
 *
 * <p>Persisted so that a suggestion can be dismissed once and stay dismissed, and so
 * the hit rate of the match engine is measurable over time.
 */
@Entity
@Table(name = "match_suggestions", indexes = {
        @Index(name = "idx_match_lost", columnList = "lost_item_id, score"),
        @Index(name = "idx_match_found", columnList = "found_item_id, score")
}, uniqueConstraints = @UniqueConstraint(
        name = "uk_match_pair", columnNames = {"lost_item_id", "found_item_id"}))
@Getter
@Setter
public class MatchSuggestion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lost_item_id", nullable = false)
    private Item lostItem;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "found_item_id", nullable = false)
    private Item foundItem;

    /** 0–100 confidence from {@code MatchService}. */
    @Column(nullable = false)
    private Integer score;

    /** Comma-separated human-readable factors, e.g. {@code category,keywords,zone}. */
    @Column(nullable = false)
    private String reasons = "";

    @Column(nullable = false)
    private Boolean dismissed = false;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
