package com.collegeconnect.backend.controller;

import com.collegeconnect.backend.dto.ClaimDtos.*;
import com.collegeconnect.backend.security.CurrentUser;
import com.collegeconnect.backend.service.ClaimService;
import com.collegeconnect.backend.service.ItemService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/claims")
public class ClaimController {

    private final ClaimService claimService;
    private final ItemService itemService;

    public ClaimController(ClaimService claimService, ItemService itemService) {
        this.claimService = claimService;
        this.itemService = itemService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ClaimResponse create(@Valid @RequestBody CreateClaimRequest request) {
        return claimService.create(request, CurrentUser.require());
    }

    @GetMapping("/my")
    public MyActivityResponse myActivity() {
        var user = CurrentUser.require();
        return claimService.myActivity(user, itemService.myReports(user));
    }

    @GetMapping("/{id}")
    public ClaimResponse get(@PathVariable Long id) {
        return claimService.get(id, CurrentUser.require());
    }

    // --- reporter decisions -------------------------------------------------

    @PostMapping("/{id}/accept")
    public ClaimResponse accept(@PathVariable Long id) {
        return claimService.accept(id, CurrentUser.require());
    }

    @PostMapping("/{id}/reject")
    public ClaimResponse reject(@PathVariable Long id) {
        return claimService.reject(id, CurrentUser.require());
    }

    @PostMapping("/{id}/cancel")
    public ClaimResponse cancel(@PathVariable Long id) {
        return claimService.cancel(id, CurrentUser.require());
    }

    // --- handover -----------------------------------------------------------

    /**
     * Starts the handover.
     *
     * <p>Either party may call this; the response carries the code only when the
     * caller is the person the item belongs to.
     */
    @PostMapping("/{id}/handover-code")
    public HandoverCodeResponse issueCode(@PathVariable Long id) {
        return claimService.issueHandoverCode(id, CurrentUser.require());
    }

    /** Codes are stored hashed, so "resend" necessarily means "issue a fresh one". */
    @PostMapping("/{id}/handover-code/resend")
    public HandoverCodeResponse resendCode(@PathVariable Long id) {
        return claimService.resendHandoverCode(id, CurrentUser.require());
    }

    @PostMapping("/{id}/verify-handover")
    public ClaimResponse verifyHandover(@PathVariable Long id,
                                        @Valid @RequestBody VerifyHandoverRequest request) {
        return claimService.verifyHandover(id, request, CurrentUser.require());
    }

    // --- disputes -----------------------------------------------------------

    @PostMapping("/{id}/dispute")
    public ClaimResponse dispute(@PathVariable Long id, @Valid @RequestBody DisputeRequest request) {
        return claimService.openDispute(id, request, CurrentUser.require());
    }

    // --- messaging ----------------------------------------------------------

    @GetMapping("/{id}/messages")
    public List<ClaimMessageResponse> messages(@PathVariable Long id) {
        return claimService.messages(id, CurrentUser.require());
    }

    @PostMapping("/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public ClaimMessageResponse sendMessage(@PathVariable Long id,
                                            @Valid @RequestBody SendMessageRequest request) {
        return claimService.sendMessage(id, request, CurrentUser.require());
    }
}
