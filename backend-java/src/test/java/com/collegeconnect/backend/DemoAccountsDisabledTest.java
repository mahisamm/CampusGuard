package com.collegeconnect.backend;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The production case for the one-tap sign-in list.
 *
 * <p>Pointing a real deployment at a database that still holds seeded rows must
 * not make this endpoint start publishing them with a shared password. A
 * refactor that drops the {@code isSeedDemo} check turns a convenience into a
 * credential disclosure, and this is the test that would fail.
 */
@TestPropertySource(properties = "campusguard.seed-demo=false")
class DemoAccountsDisabledTest extends ApiTestBase {

    @Test
    @DisplayName("returns an empty list, exposing no credentials")
    void returnsNothing() throws Exception {
        mvc.perform(get("/api/demo-accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
    }
}
