package com.collegeconnect.backend;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The one-tap sign-in list, with the demo seed on.
 *
 * <p>This endpoint hands out working passwords, so the only thing that makes it
 * acceptable is the gate. The disabled case lives in
 * {@link DemoAccountsDisabledTest} as a separate class rather than a nested one:
 * the two need different application contexts, and a nested class makes it
 * genuinely unclear from the test report which context a given test ran under.
 */
class DemoAccountsTest extends ApiTestBase {

    @Test
    @DisplayName("is reachable without a session")
    void isPublic() throws Exception {
        mvc.perform(get("/api/demo-accounts")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("lists the seeded accounts when the demo seed is on")
    void listsSeededAccounts() throws Exception {
        mvc.perform(get("/api/demo-accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].email").exists())
                .andExpect(jsonPath("$[0].password").value("campus1234"))
                // Students first: the student view is the product, and an
                // evaluator who lands on the admin dashboard sees the wrong thing.
                .andExpect(jsonPath("$[0].role").value("student"));
    }

    @Test
    @DisplayName("only ever lists demo-campus addresses")
    void onlyDemoCampusAddresses() throws Exception {
        mvc.perform(get("/api/demo-accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(!(@.email =~ /.*@demo\\.edu/))]").isEmpty());
    }
}
