package com.collegeconnect.backend.service;

import com.collegeconnect.backend.dto.PlatformDtos.CountEntry;
import com.collegeconnect.backend.dto.PlatformDtos.LeaderboardEntry;
import com.collegeconnect.backend.dto.PlatformDtos.LeaderboardResponse;
import com.collegeconnect.backend.model.NotificationType;
import com.collegeconnect.backend.model.TrustLedger;
import com.collegeconnect.backend.model.User;
import com.collegeconnect.backend.repository.TrustLedgerRepository;
import com.collegeconnect.backend.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * Reputation.
 *
 * <p>Participation is the whole ballgame for a lost-and-found network: an empty
 * feed helps nobody. Points reward the behaviour that fills it — handing things in,
 * and seeing a handover through honestly.
 */
@Service
public class TrustService {

    /** Handing in something you found and seeing it returned. */
    public static final int POINTS_ITEM_RETURNED_BY_FINDER = 25;
    /** Reporting a found item at all, even before anyone claims it. */
    public static final int POINTS_REPORTED_FOUND = 5;
    /** Completing a handover as the claimant — confirms the loop closed. */
    public static final int POINTS_CLAIM_COMPLETED = 10;
    /** Logging an item at the desk on someone else's behalf. */
    public static final int POINTS_DESK_LOG = 3;

    private final TrustLedgerRepository ledgerRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public TrustService(TrustLedgerRepository ledgerRepository,
                        UserRepository userRepository,
                        NotificationService notificationService) {
        this.ledgerRepository = ledgerRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    /**
     * Awards points once per (user, reason, reference).
     *
     * <p>The idempotency check matters: claim verification and the retention sweep can
     * both touch the same claim, and reputation that inflates on a retry is worthless.
     */
    @Transactional
    public void award(User user, int delta, String reason, String refType, Long refId) {
        if (delta == 0) return;
        if (refType != null && refId != null
                && ledgerRepository.existsByUserIdAndRefTypeAndRefIdAndReason(user.getId(), refType, refId, reason)) {
            return;
        }

        TrustLedger entry = new TrustLedger();
        entry.setUser(user);
        entry.setDelta(delta);
        entry.setReason(reason);
        entry.setRefType(refType);
        entry.setRefId(refId);
        ledgerRepository.save(entry);

        user.setTrustScore(Math.max(0, user.getTrustScore() + delta));
        userRepository.save(user);

        if (delta > 0) {
            notificationService.notify(user, NotificationType.TRUST_EARNED,
                    "+" + delta + " trust points",
                    reason + ". Your score is now " + user.getTrustScore() + ".",
                    "/leaderboard");
        }
    }

    @Transactional(readOnly = true)
    public LeaderboardResponse leaderboard(User viewer, int limit) {
        Long orgId = viewer.getOrganization().getId();
        List<User> top = userRepository.findLeaderboard(orgId, PageRequest.of(0, Math.min(Math.max(1, limit), 50)));

        List<LeaderboardEntry> entries = new ArrayList<>();
        for (int i = 0; i < top.size(); i++) {
            entries.add(LeaderboardEntry.of(i + 1, top.get(i), viewer.getId()));
        }

        List<CountEntry> byDepartment = userRepository.sumTrustByDepartment(orgId).stream()
                .map(row -> new CountEntry(
                        String.valueOf(row[0]),
                        row[1] == null ? 0L : ((Number) row[1]).longValue()))
                .toList();

        // Show the viewer their own standing even when they are outside the top N,
        // which is the common case and the reason to keep playing.
        LeaderboardEntry you = entries.stream()
                .filter(LeaderboardEntry::isYou)
                .findFirst()
                .orElseGet(() -> LeaderboardEntry.of(0, viewer, viewer.getId()));

        return new LeaderboardResponse(entries, byDepartment, you);
    }
}
