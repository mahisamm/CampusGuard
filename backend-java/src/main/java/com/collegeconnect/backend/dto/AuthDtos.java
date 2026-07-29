package com.collegeconnect.backend.dto;

import com.collegeconnect.backend.model.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class AuthDtos {

    private AuthDtos() {
    }

    /**
     * Note the absence of any {@code role} or {@code isAdmin} field.
     *
     * <p>The previous version accepted a role from the client and granted admin when
     * it read {@code "admin"} — anyone could mint themselves a moderator account.
     * Elevation now happens only through an existing admin.
     */
    public record RegisterRequest(
            @NotBlank(message = "Please enter your name")
            @Size(min = 2, max = 80, message = "Name must be between 2 and 80 characters")
            String name,

            @NotBlank(message = "Please enter your college email")
            @Email(message = "That does not look like a valid email address")
            @Size(max = 190)
            String email,

            @NotBlank(message = "Please choose a password")
            @Size(min = 10, max = 128, message = "Password must be at least 10 characters")
            String password,

            @Size(max = 80)
            String department,

            /** {@code student} or {@code faculty}; anything else is rejected. */
            @Pattern(regexp = "student|faculty", message = "Choose either student or faculty")
            String role) {
    }

    public record LoginRequest(
            @NotBlank(message = "Please enter your email")
            @Email(message = "That does not look like a valid email address")
            String email,

            @NotBlank(message = "Please enter your password")
            String password) {
    }

    public record VerifyOtpRequest(
            @NotBlank @Email String email,
            @NotBlank(message = "Enter the code from your email")
            @Pattern(regexp = "\\d{6}", message = "The code is 6 digits")
            String code) {
    }

    /**
     * Result of any step that may or may not complete sign-in.
     *
     * @param user           populated only once authentication is complete
     * @param requiresOtp    true when the caller must now submit a code
     * @param devOtp         the code itself, in console mail mode only — never in production
     */
    public record AuthResponse(
            UserDto user,
            String message,
            boolean requiresOtp,
            String devOtp) {

        public static AuthResponse signedIn(UserDto user, String message) {
            return new AuthResponse(user, message, false, null);
        }

        public static AuthResponse otpRequired(String message, String devOtp) {
            return new AuthResponse(null, message, true, devOtp);
        }
    }

    public record UserDto(
            Long id,
            String name,
            String email,
            String role,
            boolean isAdmin,
            boolean isStaff,
            String department,
            int trustScore,
            String initials,
            boolean mfaEnabled,
            Long organizationId,
            String organizationName,
            String deskLocation,
            Instant createdAt) {

        public static UserDto from(User user) {
            var org = user.getOrganization();
            return new UserDto(
                    user.getId(),
                    user.getName(),
                    user.getEmail(),
                    user.getRole().name().toLowerCase(),
                    user.isAdmin(),
                    user.getRole().isAtLeastStaff(),
                    user.getDepartment(),
                    user.getTrustScore(),
                    user.initials(),
                    Boolean.TRUE.equals(user.getMfaEnabled()),
                    org != null ? org.getId() : null,
                    org != null ? org.getName() : null,
                    org != null ? org.getDeskLocation() : null,
                    user.getCreatedAt());
        }
    }

    /** Tells the sign-up form which campus an address belongs to, before submission. */
    public record OrganizationLookupResponse(
            boolean recognised,
            String organizationName,
            String message) {
    }

    /**
     * One seeded account offered as a one-tap sign-in on the demo deployment.
     *
     * <p>Carries the password on purpose. That is only ever sound because the whole
     * list is empty unless {@code campusguard.seed-demo} is on, which the prod
     * profile forces off and cannot be overridden by an environment variable — see
     * {@code AuthService.listDemoAccounts}. These are throwaway fixtures, not
     * credentials belonging to a person.
     */
    public record DemoAccountDto(
            String name,
            String email,
            String password,
            String role,
            String description) {
    }
}
