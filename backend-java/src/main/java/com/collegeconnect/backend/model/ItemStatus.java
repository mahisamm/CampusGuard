package com.collegeconnect.backend.model;

/**
 * Lifecycle of a reported item.
 *
 * <pre>
 *   ACTIVE ──claim accepted──▶ CLAIMED ──otp verified──▶ RETURNED
 *     │  ▲                        │
 *     │  └────claim rejected──────┘
 *     │
 *     ├──retention/2 elapsed──▶ AGING ──retention elapsed──▶ UNCLAIMED ──admin──▶ ARCHIVED
 * </pre>
 */
public enum ItemStatus {
    /** Open and claimable. */
    ACTIVE,
    /** A claim has been accepted; handover in progress. Not claimable by others. */
    CLAIMED,
    /** Handover verified by OTP. Terminal, happy path. */
    RETURNED,
    /** Past half the retention window with no resolution; nudges sent. */
    AGING,
    /** Past the full retention window. Enters the admin disposal queue. */
    UNCLAIMED,
    /** Disposed, donated or withdrawn. Terminal. Retained for audit. */
    ARCHIVED;

    /** Whether a new claim may be opened against an item in this state. */
    public boolean acceptsClaims() {
        return this == ACTIVE || this == AGING || this == UNCLAIMED;
    }

    public boolean isTerminal() {
        return this == RETURNED || this == ARCHIVED;
    }
}
