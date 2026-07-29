package com.collegeconnect.backend;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Throttling on the credential endpoint.
 *
 * Without this, {@code POST /api/auth/login} is an unlimited password oracle:
 * an attacker can test a dictionary against a known campus address as fast as
 * the network allows.
 */
@TestPropertySource(properties = "campusguard.rate-limit.enabled=true")
@DisplayName("Rate limiting")
class RateLimitTest extends ApiTestBase {

    @Test
    @DisplayName("repeated sign-in attempts are eventually refused with 429")
    void loginIsThrottled() throws Exception {
        var badCredentials = Map.of("email", "priya@demo.edu", "password", "wrong-password");

        int throttled = 0;
        // The bucket allows 10 per minute; 20 attempts must run into the wall.
        for (int attempt = 0; attempt < 20; attempt++) {
            int status = mvc.perform(post("/api/auth/login")
                            .contentType("application/json")
                            .with(csrf())
                            .content(json.writeValueAsString(badCredentials)))
                    .andReturn()
                    .getResponse()
                    .getStatus();
            if (status == 429) throttled++;
        }

        assertThat(throttled)
                .as("brute-force attempts must be refused once the bucket empties")
                .isPositive();
    }

    @Test
    @DisplayName("a throttled response tells the caller when to retry")
    void throttledResponseCarriesRetryAfter() throws Exception {
        var badCredentials = Map.of("email", "jonas@demo.edu", "password", "wrong-password");

        for (int attempt = 0; attempt < 25; attempt++) {
            var response = mvc.perform(post("/api/auth/login")
                            .contentType("application/json")
                            .with(csrf())
                            .content(json.writeValueAsString(badCredentials)))
                    .andReturn()
                    .getResponse();

            if (response.getStatus() == 429) {
                assertThat(response.getHeader("Retry-After")).isNotNull();
                assertThat(response.getContentAsString()).contains("rate_limited");
                return;
            }
        }
    }
}
