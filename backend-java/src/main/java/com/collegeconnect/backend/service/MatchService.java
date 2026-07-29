package com.collegeconnect.backend.service;

import com.collegeconnect.backend.config.AppProperties;
import com.collegeconnect.backend.dto.ItemDtos.ItemResponse;
import com.collegeconnect.backend.dto.PlatformDtos.MatchResponse;
import com.collegeconnect.backend.model.*;
import com.collegeconnect.backend.repository.ItemRepository;
import com.collegeconnect.backend.repository.MatchSuggestionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Pairs lost reports with found reports.
 *
 * <p>This is the difference between a noticeboard and a recovery system. Nobody
 * scrolls a feed of four hundred umbrellas hoping to spot theirs; the system has to
 * do the looking. When a report is filed, every open counterpart is scored and
 * anything convincing is pushed to both parties immediately.
 *
 * <p>Scoring is a transparent weighted sum out of 100 rather than an opaque model,
 * for three reasons: every suggestion can be explained to the user ("same category,
 * matching keywords, same building"), it is unit-testable, and it needs no external
 * service or API key to run. {@code SEMANTIC UPGRADE} below marks the single seam
 * where embeddings would slot in if recall ever proves insufficient.
 *
 * <table>
 *   <caption>Weighting</caption>
 *   <tr><td>Category agreement</td><td>0–30</td></tr>
 *   <tr><td>Descriptive keyword overlap</td><td>0–35</td></tr>
 *   <tr><td>Location proximity</td><td>0–20</td></tr>
 *   <tr><td>Chronological plausibility</td><td>−25 to +15</td></tr>
 * </table>
 */
@Service
public class MatchService {

    private static final Logger log = LoggerFactory.getLogger(MatchService.class);

    /**
     * Words that carry no identifying signal. "Black bag lost near library" and
     * "black bag found near library" should match on <em>black</em> and <em>bag</em>,
     * not on <em>near</em>.
     */
    private static final Set<String> STOPWORDS = Set.of(
            "the", "and", "for", "with", "was", "are", "this", "that", "have", "has", "had",
            "from", "near", "any", "all", "but", "not", "you", "your", "our", "its", "it",
            "lost", "found", "missing", "please", "help", "someone", "somebody", "anyone",
            "item", "items", "thing", "things", "today", "yesterday", "morning", "evening",
            "afternoon", "night", "left", "took", "taken", "think", "maybe", "around",
            "somewhere", "there", "here", "very", "just", "also", "been", "were", "about",
            "into", "onto", "over", "under", "while", "when", "where", "which", "who");

    /** Categories that people routinely confuse when filing a report. */
    private static final Map<String, Set<String>> RELATED_CATEGORIES = Map.of(
            "Electronics", Set.of("Accessories", "Other"),
            "Bags", Set.of("Clothing", "Other"),
            "ID Cards", Set.of("Documents", "Wallets", "Other"),
            "Wallets", Set.of("ID Cards", "Documents", "Other"),
            "Keys", Set.of("Accessories", "Other"),
            "Documents", Set.of("ID Cards", "Books", "Other"),
            "Jewellery", Set.of("Accessories", "Other"),
            "Accessories", Set.of("Jewellery", "Electronics", "Other"));

    private final ItemRepository itemRepository;
    private final MatchSuggestionRepository matchRepository;
    private final NotificationService notificationService;
    private final AppProperties props;

    public MatchService(ItemRepository itemRepository,
                        MatchSuggestionRepository matchRepository,
                        NotificationService notificationService,
                        AppProperties props) {
        this.itemRepository = itemRepository;
        this.matchRepository = matchRepository;
        this.notificationService = notificationService;
        this.props = props;
    }

    // ------------------------------------------------------------------
    // Scoring
    // ------------------------------------------------------------------

    /** A score and the human-readable reasons behind it. */
    public record Score(int value, List<String> reasons) {
    }

    /**
     * Scores a candidate pairing out of 100.
     *
     * <p>Package-private rather than private so the scoring rules can be unit-tested
     * directly, without staging database rows for every case.
     */
    Score score(Item lost, Item found) {
        List<String> reasons = new ArrayList<>();
        double total = 0;

        // --- category ------------------------------------------------------
        if (lost.getCategory().equalsIgnoreCase(found.getCategory())) {
            total += 30;
            reasons.add("category");
        } else if (RELATED_CATEGORIES.getOrDefault(lost.getCategory(), Set.of())
                .contains(found.getCategory())) {
            total += 12;
            reasons.add("similar-category");
        }

        // --- descriptive keywords -----------------------------------------
        // SEMANTIC UPGRADE: swap this term-overlap measure for cosine similarity
        // over sentence embeddings to catch "phone" ↔ "mobile" ↔ "handset".
        Set<String> lostTerms = significantTerms(lost);
        Set<String> foundTerms = significantTerms(found);
        double overlap = weightedOverlap(lostTerms, foundTerms);
        if (overlap > 0) {
            total += 35 * overlap;
            if (overlap >= 0.45) reasons.add("strong-keywords");
            else if (overlap >= 0.2) reasons.add("keywords");
        }

        // --- location ------------------------------------------------------
        Zone lostZone = lost.getZone();
        Zone foundZone = found.getZone();
        if (lostZone != null && foundZone != null) {
            if (lostZone.getId().equals(foundZone.getId())) {
                total += 20;
                reasons.add("same-place");
            } else if (lostZone.getBuilding().equalsIgnoreCase(foundZone.getBuilding())) {
                total += 12;
                reasons.add("same-building");
            }
        } else if (sharesLocationWord(lost.getLocation(), found.getLocation())) {
            total += 8;
            reasons.add("nearby");
        }

        // --- chronology ----------------------------------------------------
        // An item cannot be found appreciably before it is lost. A day of slack
        // absorbs the common case of someone reporting a loss a little late.
        Instant lostAt = lost.effectiveOccurredAt();
        Instant foundAt = found.effectiveOccurredAt();
        if (lostAt != null && foundAt != null) {
            long hoursApart = Duration.between(lostAt, foundAt).toHours();
            if (hoursApart < -24) {
                total -= 25;
                reasons.add("timing-conflict");
            } else if (hoursApart <= 48) {
                total += 15;
                reasons.add("same-timeframe");
            } else if (hoursApart <= 24 * 7) {
                total += 8;
                reasons.add("close-in-time");
            } else if (hoursApart <= 24 * 30) {
                total += 3;
            }
        }

        int clamped = (int) Math.round(Math.max(0, Math.min(100, total)));
        return new Score(clamped, reasons);
    }

    /**
     * Cosine-style overlap normalised by both set sizes.
     *
     * <p>Plain intersection size would rank a rambling description above a precise
     * one purely for having more words to collide with.
     */
    private double weightedOverlap(Set<String> a, Set<String> b) {
        if (a.isEmpty() || b.isEmpty()) return 0;
        long shared = a.stream().filter(b::contains).count();
        if (shared == 0) return 0;
        return shared / Math.sqrt((double) a.size() * b.size());
    }

    private Set<String> significantTerms(Item item) {
        return tokenize(item.getTitle() + " " + item.getDescription());
    }

    /** Lowercase, strip punctuation, drop stopwords and short words, crudely singularise. */
    static Set<String> tokenize(String text) {
        if (text == null || text.isBlank()) return Set.of();
        Set<String> terms = new HashSet<>();
        for (String raw : text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+")) {
            if (raw.length() < 3 || STOPWORDS.contains(raw)) continue;
            // "bags" and "bag" are the same clue.
            String normalised = raw.length() > 3 && raw.endsWith("s") && !raw.endsWith("ss")
                    ? raw.substring(0, raw.length() - 1)
                    : raw;
            terms.add(normalised);
        }
        return terms;
    }

    private boolean sharesLocationWord(String a, String b) {
        Set<String> left = tokenize(a);
        if (left.isEmpty()) return false;
        return tokenize(b).stream().anyMatch(left::contains);
    }

    // ------------------------------------------------------------------
    // Pipeline
    // ------------------------------------------------------------------

    /**
     * Scores a newly reported item against every open counterpart, stores the
     * worthwhile pairings and alerts both sides about the convincing ones.
     */
    @Transactional
    public List<MatchSuggestion> refreshMatchesFor(Item item) {
        List<Item> candidates = itemRepository.findMatchCandidates(
                item.getOrganization().getId(), item.getType().counterpart(), item.getId());

        int minScore = props.getMatch().getMinScore();
        int notifyScore = props.getMatch().getNotifyScore();
        List<MatchSuggestion> saved = new ArrayList<>();

        for (Item candidate : candidates) {
            Item lost = item.getType() == ItemType.LOST ? item : candidate;
            Item found = item.getType() == ItemType.LOST ? candidate : item;

            // Someone matching their own two reports is noise, not a recovery.
            if (lost.getReportedBy().getId().equals(found.getReportedBy().getId())) continue;

            Score score = score(lost, found);
            if (score.value() < minScore) continue;

            Optional<MatchSuggestion> existing =
                    matchRepository.findByLostItemIdAndFoundItemId(lost.getId(), found.getId());

            MatchSuggestion suggestion = existing.orElseGet(MatchSuggestion::new);
            boolean isNew = existing.isEmpty();
            // A dismissed pairing stays dismissed; re-suggesting it is nagging.
            if (!isNew && Boolean.TRUE.equals(suggestion.getDismissed())) continue;

            suggestion.setLostItem(lost);
            suggestion.setFoundItem(found);
            suggestion.setScore(score.value());
            suggestion.setReasons(String.join(",", score.reasons()));
            saved.add(matchRepository.save(suggestion));

            if (isNew && score.value() >= notifyScore) {
                announce(lost, found, score.value());
            }
        }

        saved.sort(Comparator.comparingInt(MatchSuggestion::getScore).reversed());
        int cap = props.getMatch().getMaxSuggestions();
        log.debug("Item {} produced {} match suggestions", item.getId(), saved.size());
        return saved.size() > cap ? saved.subList(0, cap) : saved;
    }

    private void announce(Item lost, Item found, int score) {
        String confidence = MatchResponse.confidenceLabel(score);

        notificationService.notify(lost.getReportedBy(), NotificationType.MATCH_FOUND,
                "Possible match for “" + lost.getTitle() + "”",
                "Someone reported a found item that looks like a " + confidence
                        + " match (" + score + "% confidence). Take a look and claim it if it is yours.",
                "/item/" + found.getId(), true);

        notificationService.notify(found.getReportedBy(), NotificationType.MATCH_FOUND,
                "Someone may be looking for “" + found.getTitle() + "”",
                "A lost report matches the item you handed in (" + score + "% confidence).",
                "/item/" + lost.getId());
    }

    @Transactional(readOnly = true)
    public List<MatchResponse> forUser(User user) {
        return matchRepository.findLiveForUser(user.getId()).stream()
                .map(m -> toResponse(m, user.getId()))
                .limit(props.getMatch().getMaxSuggestions())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MatchResponse> forItem(Long itemId, Long viewerId) {
        return matchRepository.findLiveForItem(itemId).stream()
                .map(m -> toResponse(m, viewerId))
                .toList();
    }

    @Transactional
    public void dismiss(Long matchId, User user) {
        matchRepository.findById(matchId).ifPresent(m -> {
            boolean party = m.getLostItem().getReportedBy().getId().equals(user.getId())
                    || m.getFoundItem().getReportedBy().getId().equals(user.getId());
            if (!party) return;
            m.setDismissed(true);
            matchRepository.save(m);
        });
    }

    /** Orients the pair so the viewer's own report is always {@code yourItem}. */
    private MatchResponse toResponse(MatchSuggestion m, Long viewerId) {
        boolean viewerOwnsLost = m.getLostItem().getReportedBy().getId().equals(viewerId);
        Item yours = viewerOwnsLost ? m.getLostItem() : m.getFoundItem();
        Item theirs = viewerOwnsLost ? m.getFoundItem() : m.getLostItem();

        return new MatchResponse(
                m.getId(),
                m.getScore(),
                MatchResponse.confidenceLabel(m.getScore()),
                MatchResponse.parseReasons(m),
                ItemResponse.from(yours, 0, false),
                ItemResponse.from(theirs, 0, false),
                m.getCreatedAt());
    }
}
