package com.collegeconnect.backend.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;

/**
 * A one-time code emailed to prove control of an address.
 *
 * <p>Only the SHA-256 of the code is stored. Codes are single-use, expire, and lock
 * out after a small number of wrong guesses, which is what stops a six-digit space
 * from being trivially enumerable.
 */
@Entity
@Table(name = "email_otps",
        indexes = @Index(name = "idx_email_otps_lookup", columnList = "email, purpose, consumed_at"))
@Getter
@Setter
public class EmailOtp {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OtpPurpose purpose;

    @Column(name = "code_hash", nullable = false, length = 64)
    private String codeHash;

    /**
     * Registration details are parked here until the address is proven, so an
     * unverified account never exists in the users table.
     */
    @Column(name = "pending_name")
    private String pendingName;

    @Column(name = "pending_password_hash")
    private String pendingPasswordHash;

    @Column(name = "pending_role", length = 20)
    private String pendingRole;

    @Column(name = "pending_department")
    private String pendingDepartment;

    @Column(nullable = false)
    private Integer attempts = 0;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "consumed_at")
    private Instant consumedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public boolean isUsable() {
        return consumedAt == null && expiresAt.isAfter(Instant.now());
    }
}
