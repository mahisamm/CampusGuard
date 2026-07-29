package com.collegeconnect.backend.controller;

import com.collegeconnect.backend.dto.ApiDtos.MessageResponse;
import com.collegeconnect.backend.dto.PlatformDtos.*;
import com.collegeconnect.backend.security.CurrentUser;
import com.collegeconnect.backend.service.MatchService;
import com.collegeconnect.backend.service.NotificationService;
import com.collegeconnect.backend.service.SupportService;
import com.collegeconnect.backend.service.TrustService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Notifications, match suggestions, reputation and support. */
@RestController
@RequestMapping("/api")
public class PlatformController {

    private final NotificationService notificationService;
    private final MatchService matchService;
    private final TrustService trustService;
    private final SupportService supportService;

    public PlatformController(NotificationService notificationService,
                              MatchService matchService,
                              TrustService trustService,
                              SupportService supportService) {
        this.notificationService = notificationService;
        this.matchService = matchService;
        this.trustService = trustService;
        this.supportService = supportService;
    }

    // --- notifications ------------------------------------------------------

    @GetMapping("/notifications")
    public NotificationFeed notifications(@RequestParam(defaultValue = "25") int limit) {
        return notificationService.feed(CurrentUser.require().getId(), limit);
    }

    @PostMapping("/notifications/read-all")
    public MessageResponse markAllRead() {
        notificationService.markAllRead(CurrentUser.require().getId());
        return new MessageResponse("All notifications marked as read.");
    }

    @PostMapping("/notifications/{id}/read")
    public MessageResponse markRead(@PathVariable Long id) {
        notificationService.markRead(id, CurrentUser.require().getId());
        return new MessageResponse("Marked as read.");
    }

    // --- matches ------------------------------------------------------------

    @GetMapping("/matches")
    public List<MatchResponse> matches() {
        return matchService.forUser(CurrentUser.require());
    }

    @PostMapping("/matches/{id}/dismiss")
    public MessageResponse dismissMatch(@PathVariable Long id) {
        matchService.dismiss(id, CurrentUser.require());
        return new MessageResponse("Suggestion dismissed.");
    }

    // --- reputation ---------------------------------------------------------

    @GetMapping("/leaderboard")
    public LeaderboardResponse leaderboard(@RequestParam(defaultValue = "10") int limit) {
        return trustService.leaderboard(CurrentUser.require(), limit);
    }

    // --- support ------------------------------------------------------------

    @PostMapping("/support/ask")
    public SupportResponse ask(@Valid @RequestBody SupportRequest request) {
        return supportService.answer(request.message(), CurrentUser.require());
    }
}
