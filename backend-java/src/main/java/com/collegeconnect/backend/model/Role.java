package com.collegeconnect.backend.model;

/**
 * Server-authoritative role set.
 *
 * <p>A registration request may only ever produce {@link #STUDENT} or {@link #FACULTY}.
 * Elevated roles are granted by an existing admin or by the bootstrap seed, never by
 * anything the client sends.
 */
public enum Role {
    /** Ordinary member: report, claim, chat. */
    STUDENT,
    /** Same rights as a student today; kept distinct for reporting and future policy. */
    FACULTY,
    /** Front-desk operator: may log walk-in items on behalf of others (kiosk mode). */
    STAFF,
    /** Full moderation, disposal and dispute-resolution rights within their org. */
    ADMIN;

    /** Roles a self-service registration is permitted to request. */
    public static boolean isSelfAssignable(Role role) {
        return role == STUDENT || role == FACULTY;
    }

    public boolean isAtLeastStaff() {
        return this == STAFF || this == ADMIN;
    }

    public String authority() {
        return "ROLE_" + name();
    }
}
