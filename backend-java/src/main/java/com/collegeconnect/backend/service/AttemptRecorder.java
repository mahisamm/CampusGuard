package com.collegeconnect.backend.service;

import com.collegeconnect.backend.model.Claim;
import com.collegeconnect.backend.model.ClaimStatus;
import com.collegeconnect.backend.model.EmailOtp;
import com.collegeconnect.backend.repository.ClaimRepository;
import com.collegeconnect.backend.repository.EmailOtpRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * Persists failed-attempt counters outside the caller's transaction.
 *
 * <p>This exists because of a subtle and complete failure of the brute-force
 * protection it supports. The natural way to write the check is:
 *
 * <pre>{@code
 * claim.setOtpAttempts(claim.getOtpAttempts() + 1);
 * claimRepository.save(claim);
 * throw ApiException.badRequest("That code is not right.");   // <-- rolls it all back
 * }</pre>
 *
 * <p>The exception is what reports the failure to the user, but it is also a
 * {@code RuntimeException}, so Spring marks the surrounding transaction for
 * rollback and the increment is discarded. The counter therefore never advances,
 * the lockout never triggers, and a six-digit code stays enumerable however many
 * limits the code appears to impose — a check that reads as correct and does
 * nothing.
 *
 * <p>{@code REQUIRES_NEW} commits the increment in its own transaction before the
 * caller throws, which is the whole point of putting it in a separate bean:
 * a self-invocation would bypass the proxy and change nothing.
 */
@Component
public class AttemptRecorder {

    private final ClaimRepository claimRepository;
    private final EmailOtpRepository otpRepository;

    public AttemptRecorder(ClaimRepository claimRepository, EmailOtpRepository otpRepository) {
        this.claimRepository = claimRepository;
        this.otpRepository = otpRepository;
    }

    /**
     * Records one wrong handover code.
     *
     * @return attempts used after this failure
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int recordHandoverFailure(Long claimId, int maxAttempts) {
        Claim claim = claimRepository.findById(claimId).orElse(null);
        if (claim == null) return maxAttempts;

        int attempts = claim.getOtpAttempts() + 1;
        claim.setOtpAttempts(attempts);

        if (attempts >= maxAttempts) {
            // Escalate rather than silently allowing another five guesses.
            claim.setStatus(ClaimStatus.DISPUTED);
            claim.setDisputeReason("Automatically referred: the handover code was entered incorrectly "
                    + maxAttempts + " times.");
            claim.setDisputeOpenedAt(Instant.now());
            claim.setFlagged(true);
            claim.setOtpHash(null);
            claim.setOtpExpiresAt(null);
        }

        claimRepository.save(claim);
        return attempts;
    }

    /**
     * Records one wrong emailed verification code.
     *
     * @return attempts used after this failure
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int recordOtpFailure(Long otpId, int maxAttempts) {
        EmailOtp otp = otpRepository.findById(otpId).orElse(null);
        if (otp == null) return maxAttempts;

        int attempts = otp.getAttempts() + 1;
        otp.setAttempts(attempts);
        if (attempts >= maxAttempts) {
            otp.setConsumedAt(Instant.now());
        }
        otpRepository.save(otp);
        return attempts;
    }
}
