package com.collegeconnect.backend.controller;

import com.collegeconnect.backend.dto.AuthDtos.DemoAccountDto;
import com.collegeconnect.backend.dto.AuthDtos.OrganizationLookupResponse;
import com.collegeconnect.backend.service.AuthService;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Endpoints reachable before sign-in. */
@RestController
@RequestMapping("/api")
@Validated
public class PublicController {

    private final AuthService authService;

    public PublicController(AuthService authService) {
        this.authService = authService;
    }

    /**
     * Health probe.
     *
     * <p>Both spellings are served because the OpenAPI contract and the deployment
     * config each used a different one, and the mismatch is why the platform health
     * check was failing against a route that required authentication.
     */
    @GetMapping({"/health", "/healthz"})
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    /**
     * Hands the SPA a CSRF token.
     *
     * <p>When this application serves the built frontend the token cookie is set on
     * the initial page load. During local development the page comes from the Vite
     * dev server instead, so the client needs one explicit call to obtain it.
     */
    @GetMapping("/csrf")
    public ResponseEntity<Map<String, String>> csrf() {
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    /** Tells the sign-up form which campus an address maps to, before submission. */
    @GetMapping("/organizations/lookup")
    public ResponseEntity<OrganizationLookupResponse> lookupOrganization(
            @RequestParam @NotBlank @Email(message = "Enter a valid email address") String email) {
        return ResponseEntity.ok(authService.lookupOrganization(email));
    }

    /**
     * Seeded accounts for the one-tap sign-in on the sign-in screen.
     *
     * <p>Empty on any deployment where the demo seed is off, which the prod profile
     * pins. The sign-in screen renders nothing when the list is empty, so the
     * feature disappears rather than degrading.
     */
    @GetMapping("/demo-accounts")
    public ResponseEntity<List<DemoAccountDto>> demoAccounts() {
        return ResponseEntity.ok(authService.listDemoAccounts());
    }
}
