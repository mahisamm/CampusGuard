package com.collegeconnect.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Per-client token-bucket throttling on the endpoints worth abusing.
 *
 * <p>Without this, {@code POST /api/auth/login} is an unlimited password oracle and
 * a six-digit handover code is enumerable in seconds. Limits are deliberately
 * tighter on credential and code-checking routes than on ordinary reads.
 *
 * <p>State is in-memory, which is correct for a single instance. A multi-instance
 * deployment should swap the map for the Bucket4j Redis/Hazelcast backend; the
 * per-claim attempt counter in {@code ClaimService} still bounds code guessing
 * regardless of how many application instances are running.
 */
@Component
@Order(1)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);

    /** How long an idle bucket is kept before eviction. */
    private static final Duration IDLE_TTL = Duration.ofMinutes(30);

    private record Rule(String name, int capacity, Duration window) {
    }

    private static final Rule AUTH = new Rule("auth", 10, Duration.ofMinutes(1));
    private static final Rule OTP = new Rule("otp", 6, Duration.ofMinutes(10));
    private static final Rule WRITE = new Rule("write", 40, Duration.ofMinutes(10));
    private static final Rule GENERAL = new Rule("general", 300, Duration.ofMinutes(1));

    private record Entry(Bucket bucket, Instant lastSeen) {
    }

    private final Map<String, Entry> buckets = new ConcurrentHashMap<>();
    private final ObjectMapper objectMapper;
    private final com.collegeconnect.backend.config.AppProperties props;

    public RateLimitFilter(ObjectMapper objectMapper,
                           com.collegeconnect.backend.config.AppProperties props) {
        this.objectMapper = objectMapper;
        this.props = props;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!props.getRateLimit().isEnabled()) return true;

        String path = request.getRequestURI();
        // Never throttle static assets, health probes or preflights.
        return !path.startsWith("/api/")
                || path.startsWith("/api/docs")
                || path.startsWith("/api/openapi")
                || "OPTIONS".equalsIgnoreCase(request.getMethod());
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain)
            throws ServletException, IOException {

        Rule rule = ruleFor(request);
        String key = rule.name() + "|" + clientIp(request);

        Bucket bucket = buckets.compute(key, (k, existing) -> existing == null
                ? new Entry(newBucket(rule), Instant.now())
                : new Entry(existing.bucket(), Instant.now())).bucket();

        if (bucket.tryConsume(1)) {
            filterChain.doFilter(request, response);
            return;
        }

        log.warn("Rate limit '{}' exceeded by {} on {} {}",
                rule.name(), clientIp(request), request.getMethod(), request.getRequestURI());
        writeTooManyRequests(response, rule);
    }

    private Rule ruleFor(HttpServletRequest request) {
        String path = request.getRequestURI();
        String method = request.getMethod();

        if (path.startsWith("/api/auth/")) return AUTH;
        if (path.contains("/verify-handover") || path.contains("/verify-otp")) return OTP;
        if (!"GET".equalsIgnoreCase(method) && !"HEAD".equalsIgnoreCase(method)) return WRITE;
        return GENERAL;
    }

    private Bucket newBucket(Rule rule) {
        Bandwidth limit = Bandwidth.builder()
                .capacity(rule.capacity())
                .refillGreedy(rule.capacity(), rule.window())
                .build();
        return Bucket.builder().addLimit(limit).build();
    }

    /**
     * Trusts {@code X-Forwarded-For} only for its first hop, which is what a
     * single reverse proxy (Render, nginx) sets. Falls back to the socket address.
     */
    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int comma = forwarded.indexOf(',');
            return (comma > 0 ? forwarded.substring(0, comma) : forwarded).trim();
        }
        return request.getRemoteAddr();
    }

    private void writeTooManyRequests(HttpServletResponse response, Rule rule) throws IOException {
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader("Retry-After", String.valueOf(rule.window().toSeconds()));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", "Too many requests. Please wait a moment and try again.");
        body.put("code", "rate_limited");
        body.put("timestamp", Instant.now().toString());
        objectMapper.writeValue(response.getOutputStream(), body);
    }

    /** Keeps the map from growing without bound on a long-running instance. */
    @Scheduled(fixedDelay = 10, timeUnit = java.util.concurrent.TimeUnit.MINUTES)
    void evictIdleBuckets() {
        Instant cutoff = Instant.now().minus(IDLE_TTL);
        buckets.entrySet().removeIf(e -> e.getValue().lastSeen().isBefore(cutoff));
    }
}
