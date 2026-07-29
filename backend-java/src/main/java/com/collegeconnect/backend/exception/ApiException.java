package com.collegeconnect.backend.exception;

import org.springframework.http.HttpStatus;

/**
 * An error with a message that is safe and useful to show a user.
 *
 * <p>Anything thrown as an {@code ApiException} is rendered verbatim to the client.
 * Everything else is logged with a correlation id and reported as a generic 500, so
 * stack traces and internal details never leak through the API.
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String message) {
        this(status, message, null);
    }

    public ApiException(HttpStatus status, String message, String code) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    /** Optional machine-readable discriminator for clients that branch on error kind. */
    public String getCode() {
        return code;
    }

    public static ApiException notFound(String what) {
        return new ApiException(HttpStatus.NOT_FOUND, what + " not found.", "not_found");
    }

    public static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message, "bad_request");
    }

    public static ApiException forbidden(String message) {
        return new ApiException(HttpStatus.FORBIDDEN, message, "forbidden");
    }

    public static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message, "conflict");
    }

    public static ApiException tooManyRequests(String message) {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, message, "rate_limited");
    }
}
