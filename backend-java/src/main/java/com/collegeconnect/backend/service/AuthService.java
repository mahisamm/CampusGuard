package com.collegeconnect.backend.service;

import com.collegeconnect.backend.config.AppProperties;
import com.collegeconnect.backend.dto.AuthDtos.*;
import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.*;
import com.collegeconnect.backend.repository.EmailOtpRepository;
import com.collegeconnect.backend.repository.OrganizationRepository;
import com.collegeconnect.backend.repository.UserRepository;
import com.collegeconnect.backend.security.JwtTokenProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Registration, sign-in and email verification.
 *
 * <p>Three deliberate departures from the previous implementation:
 *
 * <ol>
 *   <li><b>Roles are never taken from the request.</b> Registration previously
 *       honoured {@code role: "admin"} and set the admin flag from it, so anyone
 *       could mint a moderator account with full access to every transaction log.
 *       Self-service can now only produce a student or faculty account.</li>
 *   <li><b>Campus membership is an exact domain match</b> against a registered
 *       organisation. The old check accepted any address whose domain merely
 *       <em>contained</em> "edu", which {@code attacker@educated.com} satisfies.</li>
 *   <li><b>Accounts do not exist until the address is proven.</b> Sign-up details
 *       are held against the verification code and only become a user row once the
 *       code comes back, so an unverified account is never a real account.</li>
 * </ol>
 */
@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final EmailOtpRepository otpRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final EmailService emailService;
    private final CodeGenerator codeGenerator;
    private final AuditService auditService;
    private final AttemptRecorder attemptRecorder;
    private final AppProperties props;

    public AuthService(UserRepository userRepository,
                       OrganizationRepository organizationRepository,
                       EmailOtpRepository otpRepository,
                       PasswordEncoder passwordEncoder,
                       JwtTokenProvider tokenProvider,
                       EmailService emailService,
                       CodeGenerator codeGenerator,
                       AuditService auditService,
                       AttemptRecorder attemptRecorder,
                       AppProperties props) {
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
        this.otpRepository = otpRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenProvider = tokenProvider;
        this.emailService = emailService;
        this.codeGenerator = codeGenerator;
        this.auditService = auditService;
        this.attemptRecorder = attemptRecorder;
        this.props = props;
    }

    /** A completed sign-in: the DTO to return, plus the token the controller sets as a cookie. */
    public record SignInResult(AuthResponse response, String token) {
    }

    // ------------------------------------------------------------------
    // Campus lookup
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public OrganizationLookupResponse lookupOrganization(String email) {
        return findOrganization(email)
                .map(org -> new OrganizationLookupResponse(true, org.getName(),
                        "Recognised as " + org.getName() + "."))
                .orElseGet(() -> new OrganizationLookupResponse(false, null,
                        "That email domain is not registered to a campus yet. "
                                + "Use your official college address, or ask your administrator to add it."));
    }

    /**
     * The seeded accounts, for the one-tap sign-in on the demo deployment.
     *
     * <p>Gated twice on purpose. The list is empty unless the demo seed is enabled,
     * and it is filtered to addresses on the demo campus — so if someone points a
     * real deployment at a database that still holds seeded rows, the endpoint
     * cannot start advertising a real person's account with a shared password.
     *
     * <p>The prod profile pins {@code seed-demo: false} as a literal rather than as
     * an environment placeholder, so {@code SEED_DEMO=true} cannot switch this on
     * in production by accident.
     */
    @Transactional(readOnly = true)
    public List<DemoAccountDto> listDemoAccounts() {
        if (!props.isSeedDemo()) return List.of();

        return userRepository.findAll().stream()
                .filter(user -> DEMO_DOMAIN.equalsIgnoreCase(domainOf(user.getEmail())))
                .sorted(Comparator.comparingInt(user -> switch (user.getRole()) {
                    // Order the list by what a first-time visitor should try first,
                    // not alphabetically: the student view is the product.
                    case STUDENT -> 0;
                    case FACULTY -> 1;
                    case STAFF -> 2;
                    case ADMIN -> 3;
                }))
                .map(user -> new DemoAccountDto(
                        user.getName(),
                        user.getEmail(),
                        DemoDataSeeder.DEMO_PASSWORD,
                        user.getRole().name().toLowerCase(Locale.ROOT),
                        describe(user)))
                .toList();
    }

    private static final String DEMO_DOMAIN = "demo.edu";

    private static String describe(User user) {
        return switch (user.getRole()) {
            case ADMIN -> "Dashboard, disputes and the audit log";
            case STAFF -> "Front desk: walk-in intake and tag codes";
            case FACULTY -> "An ordinary member, with one open report";
            case STUDENT -> user.getTrustScore() >= 40
                    ? "Has a claim waiting on a decision"
                    : "Lost an item with a strong match waiting";
        };
    }

    private Optional<Organization> findOrganization(String email) {
        String domain = domainOf(email);
        if (domain == null) return Optional.empty();
        return organizationRepository.findByEmailDomainIgnoreCaseAndActiveTrue(domain);
    }

    private String domainOf(String email) {
        if (email == null) return null;
        int at = email.lastIndexOf('@');
        if (at < 0 || at == email.length() - 1) return null;
        return email.substring(at + 1).trim().toLowerCase(Locale.ROOT);
    }

    // ------------------------------------------------------------------
    // Registration
    // ------------------------------------------------------------------

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);

        Organization organization = findOrganization(email).orElseThrow(() -> ApiException.badRequest(
                "Use your official college email address. That domain is not registered to a campus."));

        if (userRepository.existsByEmailIgnoreCase(email)) {
            // Not an enumeration risk worth hiding: the sign-in page would reveal the
            // same thing, and a vague error here just strands genuine users.
            throw ApiException.conflict("That email already has an account. Sign in instead.");
        }

        Role requestedRole = "faculty".equalsIgnoreCase(request.role()) ? Role.FACULTY : Role.STUDENT;

        String code = codeGenerator.numericCode(props.getOtp().getLength());
        otpRepository.consumeOutstanding(email, OtpPurpose.REGISTRATION, Instant.now());

        EmailOtp otp = new EmailOtp();
        otp.setEmail(email);
        otp.setPurpose(OtpPurpose.REGISTRATION);
        otp.setCodeHash(codeGenerator.hash(code));
        otp.setPendingName(request.name().trim());
        otp.setPendingPasswordHash(passwordEncoder.encode(request.password()));
        otp.setPendingRole(requestedRole.name());
        otp.setPendingDepartment(request.department() == null || request.department().isBlank()
                ? null : request.department().trim());
        otp.setExpiresAt(Instant.now().plus(props.getOtp().getTtl()));
        otpRepository.save(otp);

        emailService.sendVerificationCode(email, request.name(), code, props.getOtp().getTtl().toMinutes());
        auditService.recordAnonymous(email, "auth.register_started", "Campus: " + organization.getName());

        return AuthResponse.otpRequired(
                "We sent a 6-digit code to " + email + ". It expires in "
                        + props.getOtp().getTtl().toMinutes() + " minutes.",
                emailService.isConsoleMode() ? code : null);
    }

    @Transactional
    public SignInResult verifyRegistration(VerifyOtpRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        EmailOtp otp = consumeCode(email, OtpPurpose.REGISTRATION, request.code());

        Organization organization = findOrganization(email).orElseThrow(() ->
                ApiException.badRequest("That email domain is no longer registered to a campus."));

        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("That email already has an account. Sign in instead.");
        }

        User user = new User();
        user.setOrganization(organization);
        user.setName(otp.getPendingName());
        user.setEmail(email);
        user.setPasswordHash(otp.getPendingPasswordHash());
        user.setRole(Role.valueOf(otp.getPendingRole()));
        user.setDepartment(otp.getPendingDepartment());
        user.setEmailVerified(true);
        user.setLastLoginAt(Instant.now());
        user = userRepository.save(user);

        auditService.record(user, "auth.registered", AuditService.ENTITY_USER, user.getId(),
                "Joined " + organization.getName());

        return signIn(user, "Welcome to CampusGuard, " + user.getName().split(" ")[0] + ".");
    }

    // ------------------------------------------------------------------
    // Sign-in
    // ------------------------------------------------------------------

    @Transactional
    public Object login(LoginRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        Optional<User> found = userRepository.findByEmailIgnoreCase(email);

        // Hash regardless of whether the account exists, so response time does not
        // reveal which addresses are registered.
        if (found.isEmpty()) {
            passwordEncoder.matches(request.password(), "$2a$12$"
                    + "0123456789012345678901234567890123456789012345678901");
            auditService.recordAnonymous(email, "auth.login_failed", "No such account");
            throw new ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED,
                    "Email or password is incorrect.");
        }

        User user = found.get();
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            auditService.recordAnonymous(email, "auth.login_failed", "Wrong password");
            throw new ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED,
                    "Email or password is incorrect.");
        }
        if (Boolean.TRUE.equals(user.getSuspended())) {
            throw ApiException.forbidden("This account is suspended. Contact your campus administrator.");
        }

        if (Boolean.TRUE.equals(user.getMfaEnabled())) {
            String code = codeGenerator.numericCode(props.getOtp().getLength());
            otpRepository.consumeOutstanding(email, OtpPurpose.LOGIN, Instant.now());

            EmailOtp otp = new EmailOtp();
            otp.setEmail(email);
            otp.setPurpose(OtpPurpose.LOGIN);
            otp.setCodeHash(codeGenerator.hash(code));
            otp.setExpiresAt(Instant.now().plus(props.getOtp().getTtl()));
            otpRepository.save(otp);

            emailService.sendVerificationCode(email, user.getName(), code, props.getOtp().getTtl().toMinutes());
            return AuthResponse.otpRequired(
                    "Two-step verification is on for this account. We sent a code to " + email + ".",
                    emailService.isConsoleMode() ? code : null);
        }

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);
        auditService.record(user, "auth.login", AuditService.ENTITY_USER, user.getId(), null);

        return signIn(user, "Welcome back, " + user.getName().split(" ")[0] + ".");
    }

    @Transactional
    public SignInResult verifyLogin(VerifyOtpRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        consumeCode(email, OtpPurpose.LOGIN, request.code());

        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> ApiException.badRequest("That account no longer exists."));

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);
        auditService.record(user, "auth.login_mfa", AuditService.ENTITY_USER, user.getId(), null);

        return signIn(user, "Welcome back, " + user.getName().split(" ")[0] + ".");
    }

    @Transactional
    public UserDto toggleMfa(User user, boolean enabled) {
        user.setMfaEnabled(enabled);
        userRepository.save(user);
        auditService.record(user, enabled ? "auth.mfa_enabled" : "auth.mfa_disabled",
                AuditService.ENTITY_USER, user.getId(), null);
        return UserDto.from(user);
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    private SignInResult signIn(User user, String message) {
        String token = tokenProvider.generateToken(user.getId(), user.getEmail(), user.getRole().name());
        return new SignInResult(AuthResponse.signedIn(UserDto.from(user), message), token);
    }

    /**
     * Validates and burns a code.
     *
     * <p>Wrong guesses are counted; exhausting the allowance invalidates the code
     * outright rather than letting an attacker keep trying against the same one.
     */
    private EmailOtp consumeCode(String email, OtpPurpose purpose, String code) {
        EmailOtp otp = otpRepository
                .findFirstByEmailIgnoreCaseAndPurposeAndConsumedAtIsNullOrderByCreatedAtDesc(email, purpose)
                .orElseThrow(() -> ApiException.badRequest(
                        "That code is not valid. Request a new one."));

        if (!otp.isUsable()) {
            throw ApiException.badRequest("That code has expired. Request a new one.");
        }
        if (otp.getAttempts() >= props.getOtp().getMaxAttempts()) {
            otp.setConsumedAt(Instant.now());
            otpRepository.save(otp);
            throw ApiException.tooManyRequests("Too many incorrect codes. Request a new one.");
        }

        if (!codeGenerator.matches(code, otp.getCodeHash())) {
            // Recorded in its own transaction — the exception below would roll a
            // same-transaction increment back, leaving the code endlessly guessable.
            int attempts = attemptRecorder.recordOtpFailure(otp.getId(), props.getOtp().getMaxAttempts());
            int remaining = props.getOtp().getMaxAttempts() - attempts;
            auditService.recordAnonymous(email, "auth.otp_failed", purpose + ", " + remaining + " left");
            throw ApiException.badRequest(remaining > 0
                    ? "That code is not right. " + remaining + " attempt" + (remaining == 1 ? "" : "s") + " left."
                    : "Too many incorrect codes. Request a new one.");
        }

        otp.setConsumedAt(Instant.now());
        otpRepository.save(otp);
        return otp;
    }

    /** Hourly cleanup so expired codes do not accumulate indefinitely. */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 1, timeUnit = java.util.concurrent.TimeUnit.HOURS)
    @Transactional
    public void purgeExpiredCodes() {
        int removed = otpRepository.deleteExpiredBefore(Instant.now().minusSeconds(86_400));
        if (removed > 0) log.debug("Purged {} expired verification codes", removed);
    }
}
