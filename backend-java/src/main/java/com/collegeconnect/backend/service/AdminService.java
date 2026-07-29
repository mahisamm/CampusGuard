package com.collegeconnect.backend.service;

import com.collegeconnect.backend.dto.ApiDtos.PageResponse;
import com.collegeconnect.backend.dto.AuthDtos.UserDto;
import com.collegeconnect.backend.dto.ClaimDtos.ClaimResponse;
import com.collegeconnect.backend.dto.PlatformDtos.AuditEventResponse;
import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.Claim;
import com.collegeconnect.backend.model.ClaimStatus;
import com.collegeconnect.backend.model.Role;
import com.collegeconnect.backend.model.User;
import com.collegeconnect.backend.repository.AuditEventRepository;
import com.collegeconnect.backend.repository.ClaimRepository;
import com.collegeconnect.backend.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

/** Moderation, adjudication and the evidence trail. */
@Service
public class AdminService {

    private final ClaimRepository claimRepository;
    private final UserRepository userRepository;
    private final AuditEventRepository auditRepository;
    private final AuditService auditService;
    private final ClaimService claimService;

    public AdminService(ClaimRepository claimRepository,
                        UserRepository userRepository,
                        AuditEventRepository auditRepository,
                        AuditService auditService,
                        ClaimService claimService) {
        this.claimRepository = claimRepository;
        this.userRepository = userRepository;
        this.auditRepository = auditRepository;
        this.auditService = auditService;
        this.claimService = claimService;
    }

    @Transactional(readOnly = true)
    public PageResponse<ClaimResponse> claims(User admin, String status, int page, int limit) {
        Long orgId = admin.getOrganization().getId();
        int pageSize = Math.min(Math.max(1, limit), 100);

        ClaimStatus filter = ClaimService.parseStatus(status);
        if (filter != null) {
            List<ClaimResponse> filtered = claimRepository
                    .findByOrganizationIdAndStatus(orgId, filter).stream()
                    .map(c -> claimService.toResponse(c, admin))
                    .toList();
            return new PageResponse<>(filtered, filtered.size(), 1, filtered.size(), 1, false);
        }

        var results = claimRepository.findByOrganizationIdOrderByCreatedAtDesc(
                orgId, PageRequest.of(Math.max(1, page) - 1, pageSize));
        return PageResponse.from(results, c -> claimService.toResponse(c, admin));
    }

    /** Everything waiting on a human decision, oldest first. */
    @Transactional(readOnly = true)
    public List<ClaimResponse> disputes(User admin) {
        return claimRepository
                .findByOrganizationIdAndStatus(admin.getOrganization().getId(), ClaimStatus.DISPUTED)
                .stream()
                .sorted(java.util.Comparator.comparing(Claim::getCreatedAt))
                .map(c -> claimService.toResponse(c, admin))
                .toList();
    }

    @Transactional
    public ClaimResponse flag(Long claimId, User admin, boolean flagged) {
        Claim claim = claimRepository.findWithDetailsById(claimId)
                .orElseThrow(() -> ApiException.notFound("Claim"));
        if (!claim.getOrganization().getId().equals(admin.getOrganization().getId())) {
            throw ApiException.notFound("Claim");
        }

        claim.setFlagged(flagged);
        claimRepository.save(claim);
        auditService.record(admin, flagged ? "claim.flagged" : "claim.unflagged",
                AuditService.ENTITY_CLAIM, claimId, null);
        return claimService.toResponse(claim, admin);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditEventResponse> auditTrail(User admin, int page, int limit) {
        var results = auditRepository.findByOrganizationIdOrderByCreatedAtDesc(
                admin.getOrganization().getId(),
                PageRequest.of(Math.max(1, page) - 1, Math.min(Math.max(1, limit), 200)));
        return PageResponse.from(results, AuditEventResponse::from);
    }

    /** The chronological record for one claim — what an adjudicator reads. */
    @Transactional(readOnly = true)
    public List<AuditEventResponse> claimHistory(Long claimId, User admin) {
        Claim claim = claimRepository.findWithDetailsById(claimId)
                .orElseThrow(() -> ApiException.notFound("Claim"));
        if (!claim.getOrganization().getId().equals(admin.getOrganization().getId())) {
            throw ApiException.notFound("Claim");
        }
        return auditRepository
                .findByEntityTypeAndEntityIdOrderByCreatedAtAsc(AuditService.ENTITY_CLAIM, claimId)
                .stream()
                .map(AuditEventResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<UserDto> members(User admin, int page, int limit) {
        var results = userRepository.findByOrganizationIdOrderByCreatedAtDesc(
                admin.getOrganization().getId(),
                PageRequest.of(Math.max(1, page) - 1, Math.min(Math.max(1, limit), 100)));
        return PageResponse.from(results, UserDto::from);
    }

    /**
     * Role changes.
     *
     * <p>The only route to an elevated role. An administrator cannot demote
     * themselves, because a campus that locks itself out of its own admin panel has
     * no way back in without database access.
     */
    @Transactional
    public UserDto setRole(Long userId, String roleName, User admin) {
        User target = userRepository.findByIdAndOrganizationId(userId, admin.getOrganization().getId())
                .orElseThrow(() -> ApiException.notFound("Member"));

        if (target.getId().equals(admin.getId())) {
            throw ApiException.badRequest("You cannot change your own role.");
        }

        Role role;
        try {
            role = Role.valueOf(roleName.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("Unknown role: " + roleName);
        }

        Role previous = target.getRole();
        target.setRole(role);
        userRepository.save(target);

        auditService.record(admin, "user.role_changed", AuditService.ENTITY_USER, userId,
                target.getEmail() + ": " + previous + " → " + role);
        return UserDto.from(target);
    }

    @Transactional
    public UserDto setSuspended(Long userId, boolean suspended, User admin) {
        User target = userRepository.findByIdAndOrganizationId(userId, admin.getOrganization().getId())
                .orElseThrow(() -> ApiException.notFound("Member"));

        if (target.getId().equals(admin.getId())) {
            throw ApiException.badRequest("You cannot suspend your own account.");
        }

        target.setSuspended(suspended);
        userRepository.save(target);
        auditService.record(admin, suspended ? "user.suspended" : "user.reinstated",
                AuditService.ENTITY_USER, userId, target.getEmail());
        return UserDto.from(target);
    }
}
