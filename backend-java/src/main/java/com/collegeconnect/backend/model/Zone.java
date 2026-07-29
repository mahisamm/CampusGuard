package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/**
 * A named place on campus (building + area).
 *
 * <p>Structured location is what makes the loss heatmap and match-by-proximity
 * possible; free-text "near the stairs" cannot be aggregated.
 */
@Entity
@Table(name = "zones", indexes = @Index(name = "idx_zones_org", columnList = "organization_id"))
@Getter
@Setter
public class Zone {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(nullable = false)
    private String building;

    @Column(nullable = false)
    private String name;

    /** Marks the official lost-and-found desk, surfaced as the safe drop-off option. */
    @Column(name = "is_desk", nullable = false)
    private Boolean isDesk = false;

    @Column(nullable = false)
    private Boolean active = true;

    public String label() {
        return building + " — " + name;
    }
}
