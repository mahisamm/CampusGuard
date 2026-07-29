package com.collegeconnect.backend.model;

/** Categories of real-time notification, used for icon and grouping on the client. */
public enum NotificationType {
    /** Someone claimed an item you reported. */
    CLAIM_RECEIVED,
    /** The reporter accepted your claim. */
    CLAIM_ACCEPTED,
    /** The reporter declined your claim. */
    CLAIM_REJECTED,
    /** A handover code was issued for your claim. */
    OTP_ISSUED,
    /** The handover completed successfully. */
    HANDOVER_COMPLETE,
    /** A new chat message arrived on a claim you are party to. */
    MESSAGE_RECEIVED,
    /** The match engine found a likely counterpart for your item. */
    MATCH_FOUND,
    /** Your item is approaching the end of the retention window. */
    ITEM_AGING,
    /** A claim you are party to has been escalated to administrators. */
    DISPUTE_OPENED,
    /** Administrators resolved a dispute you are party to. */
    DISPUTE_RESOLVED,
    /** You earned reputation. */
    TRUST_EARNED
}
