package com.collegeconnect.backend.security;

import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.User;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

/**
 * Reads the authenticated principal out of the security context.
 *
 * <p>Controllers used to repeat this lookup and its null handling; centralising it
 * means every endpoint fails the same way, and no endpoint can accidentally skip
 * the check and operate on a null user.
 */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static Optional<User> find() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) return Optional.empty();
        if (auth.getPrincipal() instanceof User user) return Optional.of(user);
        return Optional.empty();
    }

    /** The signed-in user, or a 401 that the global handler renders consistently. */
    public static User require() {
        return find().orElseThrow(() ->
                new ApiException(HttpStatus.UNAUTHORIZED, "Not signed in."));
    }

    public static Long requireOrgId() {
        return require().getOrganization().getId();
    }
}
