package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * A tenant. One row per university/campus.
 *
 * <p>Tenancy is derived from the verified email domain rather than a user-supplied
 * field, so a member of one campus can never enrol themselves into another.
 */
@Entity
@Table(name = "organizations")
@Getter
@Setter
public class Organization {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    /** URL-safe identifier, e.g. {@code oakwood-university}. */
    @Column(nullable = false, unique = true)
    private String slug;

    /**
     * Exact email domain that grants membership, lowercase, no leading '@'.
     * Matched with equality — never {@code contains} — so {@code educated.com}
     * cannot masquerade as an {@code .edu} address.
     */
    @Column(name = "email_domain", nullable = false, unique = true)
    private String emailDomain;

    /** Days an item may sit unclaimed before the disposal workflow picks it up. */
    @Column(name = "retention_days", nullable = false)
    private Integer retentionDays = 90;

    /** Physical lost-and-found desk, shown to users as the safe drop-off point. */
    @Column(name = "desk_location")
    private String deskLocation;

    @Column(name = "desk_contact_email")
    private String deskContactEmail;

    @Column(nullable = false)
    private Boolean active = true;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
