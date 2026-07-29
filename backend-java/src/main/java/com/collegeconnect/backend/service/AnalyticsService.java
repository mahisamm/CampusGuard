package com.collegeconnect.backend.service;

import com.collegeconnect.backend.dto.PlatformDtos.*;
import com.collegeconnect.backend.model.*;
import com.collegeconnect.backend.repository.ClaimRepository;
import com.collegeconnect.backend.repository.ItemRepository;
import com.collegeconnect.backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

/**
 * The operational picture.
 *
 * <p>Counts are for the dashboard; the value to a facilities team is in the derived
 * numbers — where losses concentrate, what goes missing, and how long recovery
 * takes. "37% of everything lost turns up in Main Library" is a decision to put a
 * drop box there. A bar chart of totals is not.
 */
@Service
public class AnalyticsService {

    private final ItemRepository itemRepository;
    private final ClaimRepository claimRepository;
    private final UserRepository userRepository;

    public AnalyticsService(ItemRepository itemRepository,
                            ClaimRepository claimRepository,
                            UserRepository userRepository) {
        this.itemRepository = itemRepository;
        this.claimRepository = claimRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public AdminStats stats(Long orgId) {
        long total = itemRepository.countByOrganizationId(orgId);
        long returned = itemRepository.countByOrganizationIdAndStatus(orgId, ItemStatus.RETURNED);
        long found = itemRepository.countByOrganizationIdAndType(orgId, ItemType.FOUND);

        return new AdminStats(
                total,
                itemRepository.countByOrganizationIdAndType(orgId, ItemType.LOST),
                found,
                returned,
                itemRepository.countByOrganizationIdAndStatus(orgId, ItemStatus.ACTIVE),
                claimRepository.countByOrganizationIdAndStatus(orgId, ClaimStatus.PENDING),
                claimRepository.countByOrganizationIdAndStatus(orgId, ClaimStatus.DISPUTED),
                claimRepository.countByOrganizationIdAndFlaggedTrue(orgId),
                itemRepository.countByOrganizationIdAndStatus(orgId, ItemStatus.UNCLAIMED),
                userRepository.countByOrganizationId(orgId),
                // Of everything handed in, what share made it home. This is the one
                // number that says whether the service is working.
                found == 0 ? 0 : round1(100.0 * returned / found),
                medianHoursToReturn(orgId));
    }

    @Transactional(readOnly = true)
    public AnalyticsResponse analytics(Long orgId) {
        List<CountEntry> byBuilding = toCountEntries(itemRepository.countByBuilding(orgId));
        List<CountEntry> byCategory = toCountEntries(itemRepository.countByCategory(orgId));

        List<CountEntry> byStatus = new ArrayList<>();
        for (ItemStatus status : ItemStatus.values()) {
            long count = itemRepository.countByOrganizationIdAndStatus(orgId, status);
            if (count > 0) {
                byStatus.add(new CountEntry(humanise(status.name()), count));
            }
        }

        long found = itemRepository.countByOrganizationIdAndType(orgId, ItemType.FOUND);
        long returned = itemRepository.countByOrganizationIdAndStatus(orgId, ItemStatus.RETURNED);
        double returnRate = found == 0 ? 0 : round1(100.0 * returned / found);
        Double median = medianHoursToReturn(orgId);

        return new AnalyticsResponse(
                byBuilding,
                byCategory,
                byStatus,
                trend(orgId),
                median,
                returnRate,
                insights(byBuilding, byCategory, returnRate, median, found));
    }

    /**
     * Plain-language read-outs of the charts above.
     *
     * <p>A dashboard that requires interpretation gets ignored; one that states its
     * own conclusion gets acted on.
     */
    private List<String> insights(List<CountEntry> byBuilding, List<CountEntry> byCategory,
                                  double returnRate, Double medianHours, long foundCount) {
        List<String> insights = new ArrayList<>();

        long buildingTotal = byBuilding.stream().mapToLong(CountEntry::count).sum();
        if (!byBuilding.isEmpty() && buildingTotal > 0) {
            CountEntry top = byBuilding.get(0);
            if (!"Unspecified".equals(top.label())) {
                long share = Math.round(100.0 * top.count() / buildingTotal);
                insights.add("%d%% of all reports come from %s. A drop box or signage there would cut walk-ins."
                        .formatted(share, top.label()));
            }
        }

        if (!byCategory.isEmpty()) {
            insights.add("“%s” is the most commonly reported category (%d reports)."
                    .formatted(byCategory.get(0).label(), byCategory.get(0).count()));
        }

        if (foundCount >= 5) {
            if (returnRate >= 70) {
                insights.add("%.0f%% of handed-in items reach their owner — well above the 30%% typical of a physical desk."
                        .formatted(returnRate));
            } else if (returnRate < 40) {
                insights.add("Only %.0f%% of handed-in items are being collected. Consider prompting owners to file lost reports so matching can work."
                        .formatted(returnRate));
            }
        }

        if (medianHours != null) {
            if (medianHours <= 24) {
                insights.add("Half of all returns complete within %.0f hours of the report.".formatted(medianHours));
            } else {
                insights.add("Median time to return is %.1f days. Faster acceptance of claims is the usual lever."
                        .formatted(medianHours / 24));
            }
        }

        if (insights.isEmpty()) {
            insights.add("Not enough activity yet to draw conclusions. Check back once more items are reported.");
        }
        return insights;
    }

    /** Daily counts for the last 30 days. */
    private List<TrendPoint> trend(Long orgId) {
        Instant since = Instant.now().minus(Duration.ofDays(30));
        Map<LocalDate, long[]> buckets = new TreeMap<>();

        for (LocalDate d = LocalDate.now(ZoneOffset.UTC).minusDays(29);
             !d.isAfter(LocalDate.now(ZoneOffset.UTC)); d = d.plusDays(1)) {
            buckets.put(d, new long[3]);
        }

        for (Item item : itemRepository.findByStatusInAndCreatedAtBefore(
                List.of(ItemStatus.values()), Instant.now())) {
            if (!item.getOrganization().getId().equals(orgId)) continue;
            if (item.getCreatedAt().isBefore(since)) continue;

            LocalDate day = item.getCreatedAt().atZone(ZoneOffset.UTC).toLocalDate();
            long[] bucket = buckets.get(day);
            if (bucket == null) continue;

            if (item.getType() == ItemType.LOST) bucket[0]++;
            else bucket[1]++;
            if (item.getStatus() == ItemStatus.RETURNED) bucket[2]++;
        }

        return buckets.entrySet().stream()
                .map(e -> new TrendPoint(e.getKey().toString(),
                        e.getValue()[0], e.getValue()[1], e.getValue()[2]))
                .toList();
    }

    /**
     * Median, not mean: one item that sat unclaimed for six months would drag an
     * average into uselessness while the typical experience stayed unchanged.
     */
    private Double medianHoursToReturn(Long orgId) {
        List<Double> hours = itemRepository.findResolvedForCycleTime(orgId).stream()
                .filter(i -> i.getResolvedAt() != null && i.getCreatedAt() != null)
                .map(i -> Duration.between(i.getCreatedAt(), i.getResolvedAt()).toMinutes() / 60.0)
                .filter(h -> h >= 0)
                .sorted()
                .toList();

        if (hours.isEmpty()) return null;
        int mid = hours.size() / 2;
        double median = hours.size() % 2 == 1
                ? hours.get(mid)
                : (hours.get(mid - 1) + hours.get(mid)) / 2;
        return round1(median);
    }

    private List<CountEntry> toCountEntries(List<Object[]> rows) {
        return rows.stream()
                .map(row -> new CountEntry(
                        row[0] == null ? "Unspecified" : String.valueOf(row[0]),
                        row[1] == null ? 0L : ((Number) row[1]).longValue()))
                .toList();
    }

    private String humanise(String enumName) {
        String lower = enumName.toLowerCase(Locale.ROOT).replace('_', ' ');
        return Character.toUpperCase(lower.charAt(0)) + lower.substring(1);
    }

    private double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }
}
