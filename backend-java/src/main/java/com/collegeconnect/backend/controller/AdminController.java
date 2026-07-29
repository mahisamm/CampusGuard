package com.collegeconnect.backend.controller;

import com.collegeconnect.backend.dto.ApiDtos.MessageResponse;
import com.collegeconnect.backend.dto.ApiDtos.PageResponse;
import com.collegeconnect.backend.dto.AuthDtos.UserDto;
import com.collegeconnect.backend.dto.ClaimDtos.ClaimResponse;
import com.collegeconnect.backend.dto.ClaimDtos.ResolveDisputeRequest;
import com.collegeconnect.backend.dto.ItemDtos.ItemResponse;
import com.collegeconnect.backend.dto.PlatformDtos.*;
import com.collegeconnect.backend.security.CurrentUser;
import com.collegeconnect.backend.service.*;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Campus administration.
 *
 * <p>Every endpoint is scoped to the administrator's own organisation — the services
 * behind this controller resolve entities by (id, organizationId), so an id from
 * another campus resolves to nothing rather than to somebody else's data.
 */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AnalyticsService analyticsService;
    private final AdminService adminService;
    private final ClaimService claimService;
    private final ItemService itemService;
    private final RetentionService retentionService;

    public AdminController(AnalyticsService analyticsService,
                           AdminService adminService,
                           ClaimService claimService,
                           ItemService itemService,
                           RetentionService retentionService) {
        this.analyticsService = analyticsService;
        this.adminService = adminService;
        this.claimService = claimService;
        this.itemService = itemService;
        this.retentionService = retentionService;
    }

    // --- overview -----------------------------------------------------------

    @GetMapping("/stats")
    public AdminStats stats() {
        return analyticsService.stats(CurrentUser.requireOrgId());
    }

    @GetMapping("/analytics")
    public AnalyticsResponse analytics() {
        return analyticsService.analytics(CurrentUser.requireOrgId());
    }

    // --- items --------------------------------------------------------------

    @GetMapping("/items")
    public PageResponse<ItemResponse> items(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String category,
            @RequestParam(required = false, name = "q") String query,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "25") int limit) {
        // Administrators see resolved and archived records too — that is the point
        // of the master log.
        return itemService.feed(CurrentUser.require(), type, category, null, query, true, page, limit);
    }

    @DeleteMapping("/items/{id}")
    public MessageResponse deleteItem(@PathVariable Long id) {
        itemService.delete(id, CurrentUser.require());
        return new MessageResponse("Item removed.");
    }

    /** Records a disposal decision for an item nobody collected. */
    @PostMapping("/items/{id}/archive")
    public MessageResponse archiveItem(@PathVariable Long id,
                                       @RequestParam String disposition,
                                       @RequestParam(required = false) String note) {
        retentionService.archive(id, CurrentUser.require(), disposition, note);
        return new MessageResponse("Item archived as: " + disposition + ".");
    }

    // --- claims and disputes -------------------------------------------------

    @GetMapping("/claims")
    public PageResponse<ClaimResponse> claims(@RequestParam(required = false) String status,
                                              @RequestParam(defaultValue = "1") int page,
                                              @RequestParam(defaultValue = "25") int limit) {
        return adminService.claims(CurrentUser.require(), status, page, limit);
    }

    @GetMapping("/disputes")
    public List<ClaimResponse> disputes() {
        return adminService.disputes(CurrentUser.require());
    }

    @PostMapping("/claims/{id}/resolve")
    public ClaimResponse resolve(@PathVariable Long id,
                                 @Valid @RequestBody ResolveDisputeRequest request) {
        return claimService.resolveDispute(id, request, CurrentUser.require());
    }

    @PostMapping("/claims/{id}/flag")
    public ClaimResponse flag(@PathVariable Long id,
                              @RequestParam(defaultValue = "true") boolean flagged) {
        return adminService.flag(id, CurrentUser.require(), flagged);
    }

    // --- evidence -----------------------------------------------------------

    @GetMapping("/audit")
    public PageResponse<AuditEventResponse> audit(@RequestParam(defaultValue = "1") int page,
                                                  @RequestParam(defaultValue = "50") int limit) {
        return adminService.auditTrail(CurrentUser.require(), page, limit);
    }

    @GetMapping("/claims/{id}/history")
    public List<AuditEventResponse> claimHistory(@PathVariable Long id) {
        return adminService.claimHistory(id, CurrentUser.require());
    }

    // --- members ------------------------------------------------------------

    @GetMapping("/members")
    public PageResponse<UserDto> members(@RequestParam(defaultValue = "1") int page,
                                         @RequestParam(defaultValue = "25") int limit) {
        return adminService.members(CurrentUser.require(), page, limit);
    }

    @PostMapping("/members/{id}/role")
    public UserDto setRole(@PathVariable Long id, @RequestParam String role) {
        return adminService.setRole(id, role, CurrentUser.require());
    }

    @PostMapping("/members/{id}/suspend")
    public UserDto setSuspended(@PathVariable Long id,
                                @RequestParam(defaultValue = "true") boolean suspended) {
        return adminService.setSuspended(id, suspended, CurrentUser.require());
    }
}
