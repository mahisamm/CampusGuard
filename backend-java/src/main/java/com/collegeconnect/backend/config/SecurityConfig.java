package com.collegeconnect.backend.config;

import com.collegeconnect.backend.security.CsrfCookieFilter;
import com.collegeconnect.backend.security.JwtAuthenticationFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final AppProperties props;
    private final ObjectMapper objectMapper;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
                          AppProperties props,
                          ObjectMapper objectMapper) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.props = props;
        this.objectMapper = objectMapper;
    }

    /** Cost 12: ~250 ms per hash on current hardware, which is the point. */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {

        // Opting out of deferred token loading; CsrfCookieFilter then materialises it.
        var csrfHandler = new CsrfTokenRequestAttributeHandler();
        csrfHandler.setCsrfRequestAttributeName(null);

        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(csrf -> csrf
                    .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                    .csrfTokenRequestHandler(csrfHandler)
                    // Pre-authentication endpoints: the caller has no token yet, and
                    // these are protected by rate limiting plus credential checks.
                    .ignoringRequestMatchers("/api/auth/register", "/api/auth/login",
                            "/api/auth/verify-registration", "/api/auth/verify-login"))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .headers(headers -> headers
                    .contentTypeOptions(opts -> {})
                    .frameOptions(frame -> frame.sameOrigin())
                    .referrerPolicy(r -> r.policy(
                            org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter
                                    .ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                    .httpStrictTransportSecurity(hsts -> hsts
                            .includeSubDomains(true)
                            .maxAgeInSeconds(31536000))
                    .addHeaderWriter((request, response) -> {
                        // Vite emits hashed assets, so no inline script is needed;
                        // 'unsafe-inline' remains for styles only (Tailwind runtime vars).
                        response.setHeader("Content-Security-Policy",
                                "default-src 'self'; "
                                        + "img-src 'self' data: blob:; "
                                        + "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                                        + "font-src 'self' https://fonts.gstatic.com data:; "
                                        + "script-src 'self'; "
                                        // 'self' already covers a same-origin ws:/wss: upgrade — the
                                        // bare "ws: wss:" schemes this used to also allow would let a
                                        // script open a socket to any host, same-origin or not.
                                        + "connect-src 'self'; "
                                        + "frame-ancestors 'self'; "
                                        + "base-uri 'self'; "
                                        + "form-action 'self'");
                        response.setHeader("X-Content-Type-Options", "nosniff");
                        response.setHeader("Permissions-Policy",
                                "camera=(self), microphone=(), geolocation=(self), payment=()");
                    }))
            .authorizeHttpRequests(auth -> auth
                    // --- public API surface -------------------------------------
                    .requestMatchers(HttpMethod.POST,
                            "/api/auth/register", "/api/auth/login",
                            "/api/auth/verify-registration", "/api/auth/verify-login",
                            "/api/auth/logout").permitAll()
                    .requestMatchers(HttpMethod.GET,
                            "/api/health", "/api/healthz", "/api/csrf",
                            "/api/organizations/lookup").permitAll()
                    .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                    .requestMatchers("/api/docs/**", "/api/openapi.json", "/swagger-ui/**").permitAll()
                    .requestMatchers("/h2-console/**").permitAll()

                    // --- role-gated ---------------------------------------------
                    .requestMatchers("/api/admin/**").hasRole("ADMIN")
                    .requestMatchers("/api/desk/**").hasAnyRole("STAFF", "ADMIN")

                    // --- everything under /api requires a session ---------------
                    .requestMatchers("/api/**").authenticated()

                    // The STOMP handshake is an ordinary HTTP request, so the JWT
                    // filter has already run: an anonymous socket never opens.
                    .requestMatchers("/ws/**").authenticated()

                    // --- SPA shell and static assets ----------------------------
                    .anyRequest().permitAll())
            .exceptionHandling(ex -> ex
                    .authenticationEntryPoint((request, response, authException) ->
                            writeError(response, HttpStatus.UNAUTHORIZED, "Not signed in.", "unauthenticated"))
                    .accessDeniedHandler((request, response, deniedException) ->
                            writeError(response, HttpStatus.FORBIDDEN,
                                    "You do not have permission to do that.", "forbidden")));

        http.addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        http.addFilterAfter(new CsrfCookieFilter(), org.springframework.security.web.csrf.CsrfFilter.class);

        return http.build();
    }

    private void writeError(HttpServletResponse response, HttpStatus status, String message, String code)
            throws java.io.IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", message);
        body.put("code", code);
        body.put("timestamp", Instant.now().toString());
        objectMapper.writeValue(response.getOutputStream(), body);
    }

    /**
     * CORS is off by default because the SPA is served from this same origin.
     * When origins are configured they are exact matches — {@link AppProperties}
     * rejects {@code "*"} at startup, since combining it with credentialed requests
     * makes Spring throw on every single request.
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        List<String> origins = props.getCors().originList();
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        if (origins.isEmpty()) {
            return source;
        }
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-XSRF-TOKEN", "X-Requested-With"));
        config.setExposedHeaders(List.of("X-XSRF-TOKEN"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
