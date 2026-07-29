package com.collegeconnect.backend.service;

import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.*;
import com.collegeconnect.backend.repository.ItemRepository;
import com.collegeconnect.backend.repository.OrganizationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * The unglamorous half of a lost-and-found service: deciding what happens to
 * things nobody collects.
 *
 * <p>A physical lost-and-found room fills up, and universities have retention duties
 * before anything can be donated, disposed of or auctioned. Items therefore age on a
 * schedule rather than sitting {@code ACTIVE} forever:
 *
 * <pre>
 *   ACTIVE ──half the window──▶ AGING ──full window──▶ UNCLAIMED ──admin──▶ ARCHIVED
 * </pre>
 *
 * <p>{@code AGING} exists to give the reporter a nudge while the item can still be
 * claimed normally; {@code UNCLAIMED} puts it in the disposal queue with a dated
 * record of every step, which is what makes the eventual disposal defensible.
 */
@Service
public class RetentionService {

    private static final Logger log = LoggerFactory.getLogger(RetentionService.class);

    private final ItemRepository itemRepository;
    private final OrganizationRepository organizationRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    public RetentionService(ItemRepository itemRepository,
                            OrganizationRepository organizationRepository,
                            NotificationService notificationService,
                            AuditService auditService) {
        this.itemRepository = itemRepository;
        this.organizationRepository = organizationRepository;
        this.notificationService = notificationService;
        this.auditService = auditService;
    }

    @Scheduled(cron = "${campusguard.retention.sweep-cron}")
    @Transactional
    public void sweep() {
        int aged = 0;
        int expired = 0;

        for (Organization org : organizationRepository.findAll()) {
            if (!Boolean.TRUE.equals(org.getActive())) continue;

            int retentionDays = org.getRetentionDays() == null ? 90 : org.getRetentionDays();
            Instant fullCutoff = Instant.now().minus(Duration.ofDays(retentionDays));
            Instant halfCutoff = Instant.now().minus(Duration.ofDays(Math.max(1, retentionDays / 2)));

            List<Item> candidates = itemRepository.findByStatusInAndCreatedAtBefore(
                    List.of(ItemStatus.ACTIVE, ItemStatus.AGING), halfCutoff);

            for (Item item : candidates) {
                if (!item.getOrganization().getId().equals(org.getId())) continue;

                if (item.getCreatedAt().isBefore(fullCutoff)) {
                    if (item.getStatus() != ItemStatus.UNCLAIMED) {
                        item.setStatus(ItemStatus.UNCLAIMED);
                        itemRepository.save(item);
                        expired++;
                        notifyReporter(item, retentionDays, true);
                        auditService.record(null, "item.retention_expired",
                                AuditService.ENTITY_ITEM, item.getId(),
                                "Passed the " + retentionDays + "-day retention window");
                    }
                } else if (item.getStatus() == ItemStatus.ACTIVE) {
                    item.setStatus(ItemStatus.AGING);
                    itemRepository.save(item);
                    aged++;
                    notifyReporter(item, retentionDays, false);
                }
            }
        }

        if (aged + expired > 0) {
            log.info("Retention sweep: {} items aged, {} passed their retention window", aged, expired);
        }
    }

    private void notifyReporter(Item item, int retentionDays, boolean expired) {
        notificationService.notify(item.getReportedBy(), NotificationType.ITEM_AGING,
                expired
                        ? "“" + item.getTitle() + "” is now unclaimed"
                        : "“" + item.getTitle() + "” is still waiting",
                expired
                        ? "Nobody claimed this within " + retentionDays
                          + " days. The lost-and-found desk will decide what happens to it next."
                        : "This is halfway through the " + retentionDays
                          + "-day retention window. If it has been resolved offline, you can remove the report.",
                "/item/" + item.getId());
    }

    /** Administrator disposal decision, recorded against the item permanently. */
    @Transactional
    public void archive(Long itemId, User admin, String disposition, String note) {
        Item item = itemRepository.findWithDetailsById(itemId)
                .orElseThrow(() -> ApiException.notFound("Item"));
        if (!item.getOrganization().getId().equals(admin.getOrganization().getId())) {
            throw ApiException.notFound("Item");
        }
        if (item.getStatus() == ItemStatus.RETURNED) {
            throw ApiException.badRequest("This item was returned to its owner and cannot be archived.");
        }

        item.setStatus(ItemStatus.ARCHIVED);
        item.setResolvedAt(Instant.now());
        itemRepository.save(item);

        auditService.record(admin, "item.archived", AuditService.ENTITY_ITEM, itemId,
                disposition + (note == null || note.isBlank() ? "" : " — " + note));

        notificationService.notify(item.getReportedBy(), NotificationType.ITEM_AGING,
                "“" + item.getTitle() + "” has been closed",
                "The lost-and-found desk recorded this item as: " + disposition + ".",
                "/activity");
    }
}
