package com.collegeconnect.backend.exception;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Turns every failure into one predictable JSON shape.
 *
 * <pre>{@code
 * { "error": "Human readable message",
 *   "code":  "bad_request",
 *   "fields": { "title": "must not be blank" },   // validation failures only
 *   "traceId": "8f3c…",                            // unexpected failures only
 *   "timestamp": "2026-07-29T10:15:30Z" }
 * }</pre>
 *
 * <p>The {@code error} key is kept because the existing client already reads it.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Map<String, Object>> handleApi(ApiException ex) {
        return build(ex.getStatus(), ex.getMessage(), ex.getCode(), null, null);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fields = ex.getBindingResult().getFieldErrors().stream()
                .collect(Collectors.toMap(
                        FieldError::getField,
                        f -> f.getDefaultMessage() == null ? "is invalid" : f.getDefaultMessage(),
                        (a, b) -> a,
                        LinkedHashMap::new));

        String summary = fields.isEmpty()
                ? "The submitted data is invalid."
                : fields.entrySet().iterator().next().getValue();

        return build(HttpStatus.BAD_REQUEST, summary, "validation_failed", fields, null);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, Object>> handleUnreadable(HttpMessageNotReadableException ex) {
        return build(HttpStatus.BAD_REQUEST, "Request body is missing or malformed.", "bad_request", null, null);
    }

    @ExceptionHandler({MissingServletRequestParameterException.class,
            MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Map<String, Object>> handleBadParam(Exception ex) {
        return build(HttpStatus.BAD_REQUEST, "A request parameter is missing or the wrong type.",
                "bad_request", null, null);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, Object>> handleTooLarge(MaxUploadSizeExceededException ex) {
        return build(HttpStatus.PAYLOAD_TOO_LARGE, "That file is too large. The limit is 5 MB.",
                "payload_too_large", null, null);
    }

    /**
     * Spring Security's method-level and filter-level denials.
     *
     * <p>{@code @PreAuthorize} failures arrive here as {@code AccessDeniedException}
     * on Spring Security 6.2.
     */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, Object>> handleDenied(Exception ex) {
        return build(HttpStatus.FORBIDDEN, "You do not have permission to do that.", "forbidden", null, null);
    }

    /**
     * Unmatched URLs.
     *
     * <p>Both types are needed. {@code NoHandlerFoundException} is only raised when
     * {@code throw-exception-if-no-handler-found} is on; in Spring 6 the path that
     * actually fires for an unknown URL is {@code NoResourceFoundException}, thrown
     * by the static resource handler once no controller has claimed the request.
     *
     * <p>Missing the second one is not cosmetic: it fell through to the catch-all
     * below, so every unknown URL answered {@code 500} and wrote a stack trace at
     * ERROR — meaning any scanner probing {@code /wp-login.php} could fill the log
     * and the real 500s were buried among them.
     */
    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    public ResponseEntity<Map<String, Object>> handleNoHandler(Exception ex) {
        return build(HttpStatus.NOT_FOUND, "No such endpoint.", "not_found", null, null);
    }

    /**
     * Last resort. The client gets a trace id and nothing else; the full detail goes
     * to the log under that same id so support can correlate without exposing internals.
     */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleUnexpected(Exception ex, HttpServletRequest request) {
        String traceId = UUID.randomUUID().toString().substring(0, 8);
        log.error("Unhandled exception [traceId={}] on {} {}",
                traceId, request.getMethod(), request.getRequestURI(), ex);
        return build(HttpStatus.INTERNAL_SERVER_ERROR,
                "Something went wrong on our side. Quote reference " + traceId + " if you contact support.",
                "internal_error", null, traceId);
    }

    private ResponseEntity<Map<String, Object>> build(HttpStatus status,
                                                      String message,
                                                      String code,
                                                      Map<String, String> fields,
                                                      String traceId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", message);
        if (code != null) body.put("code", code);
        if (fields != null && !fields.isEmpty()) body.put("fields", fields);
        if (traceId != null) body.put("traceId", traceId);
        body.put("timestamp", Instant.now().toString());
        return ResponseEntity.status(status).body(body);
    }
}
