package com.collegeconnect.backend.service;

import com.collegeconnect.backend.dto.ApiDtos.PageResponse;
import com.collegeconnect.backend.dto.ItemDtos.CreateItemRequest;
import com.collegeconnect.backend.dto.ItemDtos.DeskLogRequest;
import com.collegeconnect.backend.dto.ItemDtos.ItemResponse;
import com.collegeconnect.backend.dto.ItemDtos.ZoneResponse;
import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.*;
import com.collegeconnect.backend.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class ItemService {

    private static final int MAX_PAGE_SIZE = 48;

    private final ItemRepository itemRepository;
    private final ClaimRepository claimRepository;
    private final ZoneRepository zoneRepository;
    private final AttachmentRepository attachmentRepository;
    private final MatchService matchService;
    private final MatchSuggestionRepository matchRepository;
    private final ClaimMessageRepository claimMessageRepository;
    private final TrustService trustService;
    private final AuditService auditService;
    private final CodeGenerator codeGenerator;

    public ItemService(ItemRepository itemRepository,
                       ClaimRepository claimRepository,
                       ZoneRepository zoneRepository,
                       AttachmentRepository attachmentRepository,
                       MatchService matchService,
                       MatchSuggestionRepository matchRepository,
                       ClaimMessageRepository claimMessageRepository,
                       TrustService trustService,
                       AuditService auditService,
                       CodeGenerator codeGenerator) {
        this.itemRepository = itemRepository;
        this.claimRepository = claimRepository;
        this.zoneRepository = zoneRepository;
        this.attachmentRepository = attachmentRepository;
        this.matchService = matchService;
        this.matchRepository = matchRepository;
        this.claimMessageRepository = claimMessageRepository;
        this.trustService = trustService;
        this.auditService = auditService;
        this.codeGenerator = codeGenerator;
    }

    // ------------------------------------------------------------------
    // Reading
    // ------------------------------------------------------------------

    /**
     * The feed.
     *
     * <p>Filtering, searching and paging all happen in SQL. The previous version
     * loaded every row in the table, filtered in Java, then ran a count query per
     * item — quadratic work for a screen that shows twelve cards.
     */
    @Transactional(readOnly = true)
    public PageResponse<ItemResponse> feed(User viewer, String type, String category,
                                           Long zoneId, String query, boolean includeResolved,
                                           int page, int limit) {
        int pageIndex = Math.max(1, page) - 1;
        int pageSize = Math.min(Math.max(1, limit), MAX_PAGE_SIZE);

        Page<Item> results = itemRepository.search(
                viewer.getOrganization().getId(),
                parseType(type),
                blankToNull(category),
                zoneId,
                normaliseQuery(query),
                includeResolved,
                PageRequest.of(pageIndex, pageSize, Sort.by(Sort.Direction.DESC, "createdAt")));

        Map<Long, Long> claimCounts = claimCounts(results.getContent().stream().map(Item::getId).toList());

        return PageResponse.from(results, item ->
                ItemResponse.from(item, claimCounts.getOrDefault(item.getId(), 0L), false));
    }

    @Transactional(readOnly = true)
    public ItemResponse get(Long id, User viewer) {
        Item item = requireVisible(id, viewer);
        // The reporter's address is shown to the reporter and to administrators only.
        boolean revealEmail = viewer.isAdmin() || item.getReportedBy().getId().equals(viewer.getId());
        return ItemResponse.from(item, claimRepository.countByItemId(id), revealEmail);
    }

    @Transactional(readOnly = true)
    public List<ItemResponse> myReports(User user) {
        List<Item> items = itemRepository.findByReportedByIdOrderByCreatedAtDesc(user.getId());
        Map<Long, Long> counts = claimCounts(items.stream().map(Item::getId).toList());
        return items.stream()
                .map(i -> ItemResponse.from(i, counts.getOrDefault(i.getId(), 0L), true))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ZoneResponse> zones(User user) {
        return zoneRepository
                .findByOrganizationIdAndActiveTrueOrderByBuildingAscNameAsc(user.getOrganization().getId())
                .stream()
                .map(z -> new ZoneResponse(z.getId(), z.getBuilding(), z.getName(), z.label(),
                        Boolean.TRUE.equals(z.getIsDesk())))
                .toList();
    }

    // ------------------------------------------------------------------
    // Writing
    // ------------------------------------------------------------------

    @Transactional
    public ItemResponse create(CreateItemRequest request, User reporter) {
        Item item = new Item();
        item.setOrganization(reporter.getOrganization());
        item.setType(ItemType.valueOf(request.type().toUpperCase(Locale.ROOT)));
        item.setReportedBy(reporter);
        applyEditableFields(item, request.title(), request.description(), request.category(),
                request.location(), request.zoneId(), request.attachmentId(), request.occurredAt(), reporter);

        item = itemRepository.save(item);

        if (item.getType() == ItemType.FOUND) {
            trustService.award(reporter, TrustService.POINTS_REPORTED_FOUND,
                    "Reported a found item", AuditService.ENTITY_ITEM, item.getId());
        }

        auditService.record(reporter, "item.created", AuditService.ENTITY_ITEM, item.getId(),
                item.getType() + ": " + item.getTitle());

        matchService.refreshMatchesFor(item);
        return ItemResponse.from(item, 0, true);
    }

    /**
     * Front-desk intake.
     *
     * <p>A guard receiving a wallet from a passer-by needs to get it onto the system
     * without that passer-by holding an account. The staff member becomes the
     * reporter of record and the item is tagged so it can be found on the shelf.
     */
    @Transactional
    public ItemResponse logAtDesk(DeskLogRequest request, User staff) {
        if (!staff.getRole().isAtLeastStaff()) {
            throw ApiException.forbidden("Only desk staff can log walk-in items.");
        }

        Item item = new Item();
        item.setOrganization(staff.getOrganization());
        item.setType(ItemType.FOUND);
        item.setReportedBy(staff);
        item.setLoggedByStaff(staff);
        item.setTagCode(uniqueTagCode(staff.getOrganization().getId()));

        String description = request.description();
        if (request.handedInBy() != null && !request.handedInBy().isBlank()) {
            description += "\n\nHanded in at the desk by: " + request.handedInBy().trim();
        }

        applyEditableFields(item, request.title(), description, request.category(),
                request.location(), request.zoneId(), request.attachmentId(), request.occurredAt(), staff);

        item = itemRepository.save(item);

        trustService.award(staff, TrustService.POINTS_DESK_LOG,
                "Logged a walk-in item at the desk", AuditService.ENTITY_ITEM, item.getId());
        auditService.record(staff, "item.desk_logged", AuditService.ENTITY_ITEM, item.getId(),
                "Tag " + item.getTagCode() + " — " + item.getTitle());

        matchService.refreshMatchesFor(item);
        return ItemResponse.from(item, 0, true);
    }

    @Transactional
    public void delete(Long id, User actor) {
        Item item = itemRepository.findWithDetailsById(id)
                .orElseThrow(() -> ApiException.notFound("Item"));

        assertSameOrg(item, actor);
        boolean owner = item.getReportedBy().getId().equals(actor.getId());
        if (!owner && !actor.isAdmin()) {
            throw ApiException.forbidden("Only the person who reported this item, or an administrator, can remove it.");
        }

        // A completed handover is the record of a return; deleting it would erase
        // the evidence trail an administrator may later need.
        if (item.getStatus() == ItemStatus.RETURNED && !actor.isAdmin()) {
            throw ApiException.badRequest("Returned items are kept as a record and cannot be deleted.");
        }

        List<Claim> claims = claimRepository.findByItemId(id);
        for (Claim claim : claims) {
            claimMessageRepository.deleteByClaimId(claim.getId());
        }
        claimRepository.deleteAll(claims);
        matchRepository.deleteByLostItemIdOrFoundItemId(id, id);
        itemRepository.delete(item);

        auditService.record(actor, owner ? "item.deleted" : "item.deleted_by_admin",
                AuditService.ENTITY_ITEM, id, item.getTitle());
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    private void applyEditableFields(Item item, String title, String description, String category,
                                     String location, Long zoneId, Long attachmentId,
                                     Instant occurredAt, User actor) {
        item.setTitle(title.trim());
        item.setDescription(description.trim());
        item.setCategory(category.trim());
        item.setLocation(location.trim());
        item.setOccurredAt(occurredAt);
        item.setStatus(ItemStatus.ACTIVE);

        if (zoneId != null) {
            Zone zone = zoneRepository.findByIdAndOrganizationId(zoneId, actor.getOrganization().getId())
                    .orElseThrow(() -> ApiException.badRequest("That campus location is not recognised."));
            item.setZone(zone);
        }

        if (attachmentId != null) {
            Attachment attachment = attachmentRepository
                    .findByIdAndOrganizationId(attachmentId, actor.getOrganization().getId())
                    .orElseThrow(() -> ApiException.badRequest("That image is no longer available. Upload it again."));
            item.setAttachment(attachment);
        }

        // Precomputed so the feed's text search is a single indexed LIKE rather than
        // string concatenation evaluated per row at query time.
        item.setSearchText((item.getTitle() + " " + item.getDescription() + " "
                + item.getCategory() + " " + item.getLocation()).toLowerCase(Locale.ROOT));
    }

    private String uniqueTagCode(Long orgId) {
        for (int attempt = 0; attempt < 10; attempt++) {
            String code = codeGenerator.tagCode();
            if (!itemRepository.existsByOrganizationIdAndTagCode(orgId, code)) return code;
        }
        throw new IllegalStateException("Could not allocate a unique tag code after 10 attempts");
    }

    private Map<Long, Long> claimCounts(List<Long> itemIds) {
        if (itemIds.isEmpty()) return Map.of();
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : claimRepository.countByItemIds(itemIds)) {
            counts.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
        }
        return counts;
    }

    /** Loads an item and proves it belongs to the viewer's campus. */
    Item requireVisible(Long id, User viewer) {
        Item item = itemRepository.findWithDetailsById(id)
                .orElseThrow(() -> ApiException.notFound("Item"));
        assertSameOrg(item, viewer);
        return item;
    }

    private void assertSameOrg(Item item, User viewer) {
        if (!item.getOrganization().getId().equals(viewer.getOrganization().getId())) {
            // Deliberately 404, not 403: confirming existence would leak the fact
            // that this id is a real item at another campus.
            throw ApiException.notFound("Item");
        }
    }

    private ItemType parseType(String type) {
        if (type == null || type.isBlank() || "all".equalsIgnoreCase(type)) return null;
        try {
            return ItemType.valueOf(type.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("Filter type must be lost, found or all.");
        }
    }

    private String normaliseQuery(String query) {
        if (query == null || query.isBlank()) return null;
        return query.trim().toLowerCase(Locale.ROOT);
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() || "all".equalsIgnoreCase(value) ? null : value.trim();
    }
}
