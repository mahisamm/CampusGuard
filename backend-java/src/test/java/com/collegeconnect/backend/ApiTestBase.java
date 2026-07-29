package com.collegeconnect.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Shared plumbing for the HTTP-level tests.
 *
 * These drive the application the way a browser does — through the real filter
 * chain, with the real session cookie and CSRF handling — because the defects
 * this rewrite fixed were overwhelmingly at that layer rather than inside a
 * service method.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class ApiTestBase {

    /** Every demo account shares this password; see DemoDataSeeder. */
    protected static final String PASSWORD = "campus1234";

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected ObjectMapper json;

    /** Signs in and returns the session cookie to attach to later requests. */
    protected Cookie signIn(String email) throws Exception {
        MvcResult result = mvc.perform(post("/api/auth/login")
                        .contentType("application/json")
                        .with(csrf())
                        .content(json.writeValueAsString(Map.of("email", email, "password", PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();

        Cookie cookie = result.getResponse().getCookie("cg_session");
        if (cookie == null) {
            throw new AssertionError("Sign-in did not set a session cookie for " + email);
        }
        return cookie;
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    protected MockHttpServletRequestBuilder authedPost(String path, Cookie session, Object payload)
            throws Exception {
        MockHttpServletRequestBuilder builder = post(path).cookie(session).with(csrf());
        if (payload != null) {
            builder.contentType("application/json").content(json.writeValueAsString(payload));
        }
        return builder;
    }

    protected MockHttpServletRequestBuilder authedGet(String path, Cookie session) {
        return get(path).cookie(session);
    }
}
