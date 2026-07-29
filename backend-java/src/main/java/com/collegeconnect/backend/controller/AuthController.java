package com.collegeconnect.backend.controller;

import com.collegeconnect.backend.config.AppProperties;
import com.collegeconnect.backend.dto.ApiDtos.MessageResponse;
import com.collegeconnect.backend.dto.AuthDtos.*;
import com.collegeconnect.backend.security.CurrentUser;
import com.collegeconnect.backend.service.AuthService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;

@RestController
@RequestMapping("/api/auth")
@Validated
public class AuthController {

    private final AuthService authService;
    private final AppProperties props;

    public AuthController(AuthService authService, AppProperties props) {
        this.authService = authService;
        this.props = props;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.ok(authService.register(request));
    }

    @PostMapping("/verify-registration")
    public ResponseEntity<AuthResponse> verifyRegistration(@Valid @RequestBody VerifyOtpRequest request) {
        AuthService.SignInResult result = authService.verifyRegistration(request);
        return withSessionCookie(result);
    }

    /**
     * Password check.
     *
     * <p>Returns either a completed sign-in or a "code required" response when the
     * account has two-step verification enabled, so the client branches on one field
     * rather than on a status code.
     */
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        Object outcome = authService.login(request);
        if (outcome instanceof AuthService.SignInResult result) {
            return withSessionCookie(result);
        }
        return ResponseEntity.ok((AuthResponse) outcome);
    }

    @PostMapping("/verify-login")
    public ResponseEntity<AuthResponse> verifyLogin(@Valid @RequestBody VerifyOtpRequest request) {
        return withSessionCookie(authService.verifyLogin(request));
    }

    @PostMapping("/logout")
    public ResponseEntity<MessageResponse> logout() {
        // Max-age zero with an identical name/path is what actually removes it;
        // simply not sending a new cookie leaves the old one live for a week.
        ResponseCookie cleared = buildCookie("", Duration.ZERO);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cleared.toString())
                .body(new MessageResponse("Signed out."));
    }

    @GetMapping("/me")
    public ResponseEntity<UserDto> me() {
        return ResponseEntity.ok(UserDto.from(CurrentUser.require()));
    }

    @PostMapping("/mfa")
    public ResponseEntity<UserDto> setMfa(@RequestParam boolean enabled) {
        return ResponseEntity.ok(authService.toggleMfa(CurrentUser.require(), enabled));
    }

    private ResponseEntity<AuthResponse> withSessionCookie(AuthService.SignInResult result) {
        ResponseCookie cookie = buildCookie(result.token(), props.getJwt().getTtl());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(result.response());
    }

    /**
     * The session cookie.
     *
     * <p>HttpOnly puts it out of reach of any script on the page, which is the whole
     * reason not to keep the token in {@code localStorage}. {@code SameSite=Lax}
     * means it is not attached to cross-site form posts, so it is not usable as a
     * CSRF vector even before the token check.
     */
    private ResponseCookie buildCookie(String value, Duration maxAge) {
        return ResponseCookie.from(props.getJwt().getCookieName(), value)
                .httpOnly(true)
                .secure(props.getJwt().isSecureCookie())
                .sameSite("Lax")
                .path("/")
                .maxAge(maxAge)
                .build();
    }

    /** Simple readiness signal the client can call before rendering. */
    public record HealthPing(@NotBlank String status) {
    }
}
