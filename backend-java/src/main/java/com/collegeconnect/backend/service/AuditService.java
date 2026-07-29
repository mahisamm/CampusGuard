package com.collegeconnect.backend.service;

import com.collegeconnect.backend.model.AuditEvent;
import com.collegeconnect.backend.model.User;
import com.collegeconnect.backend.repository.AuditEventRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Writes the evidence trail.
 *
 * <p>Every record is written in its own transaction ({@code REQUIRES_NEW}) so that a
 * business operation rolling back still leaves the attempt on record — a failed
 * handover verification is precisely the kind of event an adjudicator needs to see.
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AuditEventRepository repository;

    public AuditService(AuditEventRepository repository) {
        this.repository = repository;
    }

    public static final String ENTITY_CLAIM = "claim";
    public static final String ENTITY_ITEM = "item";
    public static final String ENTITY_USER = "user";

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(User actor, String action, String entityType, Long entityId, String detail) {
        try {
            AuditEvent event = new AuditEvent();
            if (actor != null) {
                event.setActorUserId(actor.getId());
                event.setActorEmail(actor.getEmail());
                if (actor.getOrganization() != null) {
                    event.setOrganizationId(actor.getOrganization().getId());
                }
            }
            event.setAction(action);
            event.setEntityType(entityType);
            event.setEntityId(entityId);
            event.setDetail(detail);
            event.setIpAddress(currentIp());
            repository.save(event);
        } catch (Exception ex) {
            // Auditing must never be the reason a user-facing request fails.
            log.error("Failed to write audit event action={} entity={}:{}", action, entityType, entityId, ex);
        }
    }

    /** For events with no authenticated actor, such as a failed sign-in. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordAnonymous(String email, String action, String detail) {
        try {
            AuditEvent event = new AuditEvent();
            event.setActorEmail(email);
            event.setAction(action);
            event.setDetail(detail);
            event.setIpAddress(currentIp());
            repository.save(event);
        } catch (Exception ex) {
            log.error("Failed to write anonymous audit event action={}", action, ex);
        }
    }

    private String currentIp() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs)) {
            return null;
        }
        HttpServletRequest request = attrs.getRequest();
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int comma = forwarded.indexOf(',');
            String ip = (comma > 0 ? forwarded.substring(0, comma) : forwarded).trim();
            return ip.length() > 45 ? ip.substring(0, 45) : ip;
        }
        return request.getRemoteAddr();
    }
}
