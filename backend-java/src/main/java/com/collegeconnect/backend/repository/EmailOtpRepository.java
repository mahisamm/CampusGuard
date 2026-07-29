package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.EmailOtp;
import com.collegeconnect.backend.model.OtpPurpose;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface EmailOtpRepository extends JpaRepository<EmailOtp, Long> {

    /** Most recent unconsumed code for this address and purpose. */
    Optional<EmailOtp> findFirstByEmailIgnoreCaseAndPurposeAndConsumedAtIsNullOrderByCreatedAtDesc(
            String email, OtpPurpose purpose);

    /** Issuing a new code invalidates any earlier one, so only one is ever live. */
    @Modifying
    @Query("""
            UPDATE EmailOtp o SET o.consumedAt = :now
            WHERE LOWER(o.email) = LOWER(:email) AND o.purpose = :purpose AND o.consumedAt IS NULL
            """)
    int consumeOutstanding(@Param("email") String email,
                           @Param("purpose") OtpPurpose purpose,
                           @Param("now") Instant now);

    @Modifying
    @Query("DELETE FROM EmailOtp o WHERE o.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") Instant cutoff);
}
