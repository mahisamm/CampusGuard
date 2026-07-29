package com.collegeconnect.backend.config;

import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.Setter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Arrays;
import java.util.List;

/**
 * Typed application configuration, plus the startup checks that turn a
 * misconfigured deployment into an immediate, legible boot failure rather than a
 * subtle security hole discovered in production.
 */
@Component
@ConfigurationProperties(prefix = "campusguard")
@Getter
@Setter
public class AppProperties {

    private static final Logger log = LoggerFactory.getLogger(AppProperties.class);

    /** Shortest secret we will accept: 256 bits of entropy for HS256. */
    private static final int MIN_SECRET_LENGTH = 32;

    private final Cors cors = new Cors();
    private final Jwt jwt = new Jwt();
    private final Otp otp = new Otp();
    private final Upload upload = new Upload();
    private final Match match = new Match();
    private final Retention retention = new Retention();
    private final Mail mail = new Mail();
    private final RateLimit rateLimit = new RateLimit();

    private boolean seedDemo = false;

    private final Environment environment;

    public AppProperties(Environment environment) {
        this.environment = environment;
    }

    @Getter
    @Setter
    public static class Cors {
        /** Empty means same-origin deployment: no cross-origin requests permitted. */
        private String allowedOrigins = "";

        public List<String> originList() {
            if (allowedOrigins == null || allowedOrigins.isBlank()) return List.of();
            return Arrays.stream(allowedOrigins.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
        }
    }

    @Getter
    @Setter
    public static class Jwt {
        private String secret = "";
        private Duration ttl = Duration.ofDays(7);
        private String cookieName = "cg_session";
        private boolean secureCookie = false;
    }

    @Getter
    @Setter
    public static class Otp {
        private int length = 6;
        private Duration ttl = Duration.ofMinutes(10);
        private int maxAttempts = 5;
        private Duration handoverTtl = Duration.ofMinutes(15);
        private int handoverMaxAttempts = 5;
    }

    @Getter
    @Setter
    public static class Upload {
        private int maxBytes = 5 * 1024 * 1024;
        private String allowedContentTypes = "image/jpeg,image/png,image/webp";

        public List<String> contentTypeList() {
            return Arrays.stream(allowedContentTypes.split(",")).map(String::trim).toList();
        }
    }

    @Getter
    @Setter
    public static class Match {
        private int minScore = 45;
        private int notifyScore = 70;
        private int maxSuggestions = 8;
    }

    @Getter
    @Setter
    public static class Retention {
        private String sweepCron = "0 15 3 * * *";
    }

    @Getter
    @Setter
    public static class RateLimit {
        /**
         * Turned off only by the integration suite, which drives the sign-in
         * endpoint far harder than any real client would. A dedicated test
         * re-enables it and asserts that throttling still fires.
         */
        private boolean enabled = true;
    }

    @Getter
    @Setter
    public static class Mail {
        private String from = "CampusGuard <no-reply@campusguard.local>";
        /** {@code console} or {@code smtp}. */
        private String mode = "console";

        public boolean isSmtp() {
            return "smtp".equalsIgnoreCase(mode);
        }
    }

    public boolean isProd() {
        return Arrays.asList(environment.getActiveProfiles()).contains("prod");
    }

    /**
     * Fail fast on configuration that is unsafe in production.
     *
     * <p>Every check here corresponds to a way this application has already been
     * deployed broken: a missing signing key, a wildcard CORS origin combined with
     * credentialed requests (which Spring rejects at request time, not at boot),
     * or cookies sent without the Secure flag over the public internet.
     */
    @PostConstruct
    void validate() {
        boolean prod = isProd();

        if (jwt.getSecret() == null || jwt.getSecret().isBlank()) {
            if (prod) {
                throw new IllegalStateException("""
                        JWT_SECRET is not set. Refusing to start in the prod profile with an \
                        unsigned or predictable session key. Generate one with:
                          openssl rand -base64 48""");
            }
            jwt.setSecret("dev-only-insecure-secret-" + "0".repeat(MIN_SECRET_LENGTH));
            log.warn("JWT_SECRET is unset — using a throwaway development key. "
                    + "Never run the prod profile without a real secret.");
        } else if (jwt.getSecret().length() < MIN_SECRET_LENGTH) {
            throw new IllegalStateException(
                    "JWT_SECRET must be at least " + MIN_SECRET_LENGTH + " characters (256 bits); got "
                            + jwt.getSecret().length());
        }

        List<String> origins = cors.originList();
        if (origins.contains("*")) {
            throw new IllegalStateException("""
                    ALLOWED_ORIGINS contains "*", which cannot be combined with credentialed \
                    requests — Spring rejects every request at runtime with this setting. \
                    List exact origins, or leave it empty for a same-origin deployment.""");
        }

        if (prod && !jwt.isSecureCookie()) {
            throw new IllegalStateException(
                    "JWT_SECURE_COOKIE must be true in prod: session cookies would otherwise be "
                            + "transmitted over plain HTTP.");
        }

        if (prod && mail.isSmtp() && environment.getProperty("spring.mail.host", "").isBlank()) {
            throw new IllegalStateException(
                    "MAIL_MODE=smtp but SMTP_HOST is empty. Set SMTP_* or use MAIL_MODE=console.");
        }

        if (origins.isEmpty()) {
            log.info("CORS disabled (same-origin deployment: the SPA is served by this application).");
        } else {
            log.info("CORS enabled for origins: {}", origins);
        }
        log.info("Mail delivery mode: {}", mail.getMode());
    }
}
