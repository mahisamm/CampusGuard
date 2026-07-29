package com.collegeconnect.backend.model;

/**
 * Lifecycle of a claim.
 *
 * <pre>
 *   PENDING ──reporter accepts──▶ ACCEPTED ──otp issued──▶ AWAITING_HANDOVER
 *      │                              │                          │
 *      ├──reporter rejects──▶ REJECTED│                          ├──otp verified──▶ VERIFIED
 *      │                              │                          │
 *      └──────────either party disputes──────────▶ DISPUTED ◀─────┘
 *                                                     │
 *                                         admin resolves ──▶ VERIFIED | REJECTED
 *   CANCELLED ◀── claimant withdraws (from PENDING or ACCEPTED)
 * </pre>
 */
public enum ClaimStatus {
    /** Submitted, waiting on the reporter to review the proof. */
    PENDING,
    /** Reporter accepted. Chat is open; no OTP issued yet. */
    ACCEPTED,
    /** OTP issued and live. Claimant must present it to close the handover. */
    AWAITING_HANDOVER,
    /** OTP verified. Item returned. Terminal, happy path. */
    VERIFIED,
    /** Reporter declined the proof. Item returns to the pool. */
    REJECTED,
    /** Claimant withdrew. Item returns to the pool. */
    CANCELLED,
    /** Frozen pending admin adjudication. No OTP action permitted. */
    DISPUTED;

    /** Chat is available once the parties are formally connected. */
    public boolean allowsChat() {
        return this == ACCEPTED || this == AWAITING_HANDOVER || this == DISPUTED || this == VERIFIED;
    }

    public boolean isTerminal() {
        return this == VERIFIED || this == REJECTED || this == CANCELLED;
    }

    /** States from which the item should be released back to other claimants. */
    public boolean releasesItem() {
        return this == REJECTED || this == CANCELLED;
    }
}
