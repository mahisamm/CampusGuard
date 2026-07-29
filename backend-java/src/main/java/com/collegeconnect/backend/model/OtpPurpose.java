package com.collegeconnect.backend.model;

/** What an emailed one-time code authorises. Codes are never valid across purposes. */
public enum OtpPurpose {
    /** Prove control of the college address before the account is activated. */
    REGISTRATION,
    /** Second factor at login, for accounts with MFA enabled. */
    LOGIN
}
