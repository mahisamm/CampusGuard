package com.collegeconnect.backend.service;

import com.collegeconnect.backend.dto.PlatformDtos.NotificationFeed;
import com.collegeconnect.backend.dto.PlatformDtos.NotificationResponse;
import com.collegeconnect.backend.model.Notification;
import com.collegeconnect.backend.model.NotificationType;
import com.collegeconnect.backend.model.User;
import com.collegeconnect.backend.repository.NotificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Durable notifications with live delivery.
 *
 * <p>The row is committed before the socket push, so a recipient who is offline at
 * send time still finds the notification waiting in the bell. The push is
 * best-effort: a dead socket must never roll back the action that caused it.
 */
@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private static final String USER_QUEUE = "/queue/notifications";
    private static final String CLAIM_TOPIC_PREFIX = "/topic/claim.";

    private final NotificationRepository repository;
    private final SimpMessagingTemplate messaging;
    private final EmailService emailService;

    public NotificationService(NotificationRepository repository,
                               SimpMessagingTemplate messaging,
                               EmailService emailService) {
        this.repository = repository;
        this.messaging = messaging;
        this.emailService = emailService;
    }

    @Transactional
    public void notify(User recipient, NotificationType type, String title, String body, String linkUrl) {
        notify(recipient, type, title, body, linkUrl, false);
    }

    /**
     * @param alsoEmail reserved for events a user would want to know about even when
     *                  they are not looking at the app — an accepted claim, a dispute.
     */
    @Transactional
    public void notify(User recipient, NotificationType type, String title, String body,
                       String linkUrl, boolean alsoEmail) {
        Notification notification = new Notification();
        notification.setUser(recipient);
        notification.setType(type);
        notification.setTitle(title);
        notification.setBody(body);
        notification.setLinkUrl(linkUrl);
        repository.save(notification);

        push(recipient.getId(), NotificationResponse.from(notification));

        if (alsoEmail) {
            emailService.sendClaimNotification(recipient.getEmail(), recipient.getName(), title, body);
        }
    }

    /** Fan-out helper that skips a recipient (usually the actor who caused the event). */
    @Transactional
    public void notifyAllExcept(List<User> recipients, Long excludeUserId, NotificationType type,
                                String title, String body, String linkUrl) {
        for (User recipient : recipients) {
            if (recipient.getId().equals(excludeUserId)) continue;
            notify(recipient, type, title, body, linkUrl);
        }
    }

    private void push(Long userId, NotificationResponse payload) {
        try {
            messaging.convertAndSendToUser(String.valueOf(userId), USER_QUEUE, payload);
        } catch (Exception ex) {
            log.warn("Live notification push failed for user {} (stored regardless)", userId, ex);
        }
    }

    /** Broadcasts a chat message to both parties watching a claim. */
    public void pushClaimEvent(Long claimId, String event, Object payload) {
        try {
            messaging.convertAndSend(CLAIM_TOPIC_PREFIX + claimId,
                    Map.of("event", event, "payload", payload));
        } catch (Exception ex) {
            log.warn("Claim event push failed for claim {}", claimId, ex);
        }
    }

    @Transactional(readOnly = true)
    public NotificationFeed feed(Long userId, int limit) {
        List<NotificationResponse> items = repository
                .findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(0, Math.min(Math.max(limit, 1), 100)))
                .stream()
                .map(NotificationResponse::from)
                .toList();
        return new NotificationFeed(items, repository.countByUserIdAndReadAtIsNull(userId));
    }

    @Transactional
    public long markAllRead(Long userId) {
        repository.markAllRead(userId, Instant.now());
        return 0;
    }

    @Transactional
    public void markRead(Long notificationId, Long userId) {
        repository.markRead(notificationId, userId, Instant.now());
    }
}
