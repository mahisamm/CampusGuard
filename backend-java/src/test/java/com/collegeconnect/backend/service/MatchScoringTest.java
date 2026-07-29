package com.collegeconnect.backend.service;

import com.collegeconnect.backend.config.AppProperties;
import com.collegeconnect.backend.model.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The match engine's scoring rules.
 *
 * Pure unit tests with no Spring context: the scorer is the piece of this system
 * most likely to be tuned, and it needs to be cheap to re-verify after every
 * adjustment. Each case is a scenario a real campus produces.
 */
class MatchScoringTest {

    private final MatchService matchService =
            new MatchService(null, null, null, new AppProperties(new MockEnvironment()));

    private static Organization org() {
        Organization organization = new Organization();
        organization.setId(1L);
        organization.setName("Test University");
        return organization;
    }

    private static Zone zone(long id, String building, String name) {
        Zone zone = new Zone();
        zone.setId(id);
        zone.setBuilding(building);
        zone.setName(name);
        return zone;
    }

    private static Item item(ItemType type, String title, String description,
                             String category, Zone zone, Instant occurredAt) {
        Item item = new Item();
        item.setId(type == ItemType.LOST ? 1L : 2L);
        item.setOrganization(org());
        item.setType(type);
        item.setTitle(title);
        item.setDescription(description);
        item.setCategory(category);
        item.setLocation("somewhere");
        item.setZone(zone);
        item.setOccurredAt(occurredAt);
        item.setCreatedAt(occurredAt);
        return item;
    }

    private static Instant hoursAgo(int hours) {
        return Instant.now().minus(Duration.ofHours(hours));
    }

    @Nested
    @DisplayName("Tokenisation")
    class Tokenisation {

        @Test
        void stripsStopwordsAndShortWords() {
            assertThat(MatchService.tokenize("The black bag was lost near the library"))
                    .containsExactlyInAnyOrder("black", "bag", "library");
        }

        @Test
        void treatsPluralAndSingularAsTheSameClue() {
            assertThat(MatchService.tokenize("keys")).isEqualTo(MatchService.tokenize("key"));
        }

        @Test
        void doesNotManglePossessivesEndingInDoubleS() {
            // "glass" must not become "glas", or it stops matching "glasses".
            assertThat(MatchService.tokenize("glass")).containsExactly("glass");
        }

        @Test
        void handlesEmptyAndNullSafely() {
            assertThat(MatchService.tokenize(null)).isEmpty();
            assertThat(MatchService.tokenize("  ")).isEmpty();
        }
    }

    @Nested
    @DisplayName("Scoring")
    class Scoring {

        @Test
        void scoresAnObviousPairVeryHighly() {
            Zone library = zone(1, "Main Library", "Second Floor");

            Item lost = item(ItemType.LOST, "Black leather laptop bag",
                    "Black Samsonite laptop bag, broken zip pull on the front pocket, grey charger inside",
                    "Bags", library, hoursAgo(30));

            Item found = item(ItemType.FOUND, "Black laptop bag by the printers",
                    "Found a black laptop bag with a broken zipper on the front pocket and a charger inside",
                    "Bags", library, hoursAgo(26));

            var score = matchService.score(lost, found);

            assertThat(score.value()).isGreaterThanOrEqualTo(70);
            assertThat(score.reasons()).contains("category", "same-place", "same-timeframe");
        }

        @Test
        void scoresUnrelatedItemsBelowTheNoiseFloor() {
            Item lost = item(ItemType.LOST, "Prescription glasses",
                    "Gold rimmed glasses in a red case", "Accessories",
                    zone(1, "Science Block", "Lecture Theatre A"), hoursAgo(10));

            Item found = item(ItemType.FOUND, "Football boots",
                    "Muddy size nine football boots left in the changing rooms", "Sports Equipment",
                    zone(2, "Sports Complex", "Changing Rooms"), hoursAgo(10));

            assertThat(matchService.score(lost, found).value()).isLessThan(45);
        }

        @Test
        void penalisesAnItemFoundLongBeforeItWasLost() {
            Zone library = zone(1, "Main Library", "Second Floor");

            Item lost = item(ItemType.LOST, "Silver water bottle",
                    "Silver insulated bottle covered in band stickers", "Other", library, hoursAgo(2));

            // Found a week before it was reportedly lost — cannot be the same object.
            Item found = item(ItemType.FOUND, "Silver water bottle",
                    "Silver insulated bottle covered in band stickers", "Other", library, hoursAgo(24 * 7));

            var score = matchService.score(lost, found);

            assertThat(score.reasons()).contains("timing-conflict");
            // Still recognisably similar, but the impossibility must cost it.
            var sameThingSameDay = matchService.score(
                    lost,
                    item(ItemType.FOUND, "Silver water bottle",
                            "Silver insulated bottle covered in band stickers", "Other", library, hoursAgo(1)));
            assertThat(score.value()).isLessThan(sameThingSameDay.value());
        }

        @Test
        void creditsRelatedCategoriesPeopleRoutinelyConfuse() {
            Zone union = zone(1, "Student Union", "Food Court");

            Item lost = item(ItemType.LOST, "Student ID card",
                    "Campus identity card, student number ending 4471", "ID Cards", union, hoursAgo(5));

            Item found = item(ItemType.FOUND, "Card found near the food court",
                    "Campus identity card, student number ending 4471", "Wallets", union, hoursAgo(4));

            assertThat(matchService.score(lost, found).reasons()).contains("similar-category");
        }

        @Test
        void ranksSameZoneAboveSameBuilding() {
            Item lost = item(ItemType.LOST, "Blue umbrella", "Plain blue folding umbrella",
                    "Other", zone(1, "Main Library", "Ground Floor"), hoursAgo(6));

            Item sameZone = item(ItemType.FOUND, "Blue umbrella", "Plain blue folding umbrella",
                    "Other", zone(1, "Main Library", "Ground Floor"), hoursAgo(5));

            Item sameBuilding = item(ItemType.FOUND, "Blue umbrella", "Plain blue folding umbrella",
                    "Other", zone(2, "Main Library", "Second Floor"), hoursAgo(5));

            assertThat(matchService.score(lost, sameZone).value())
                    .isGreaterThan(matchService.score(lost, sameBuilding).value());
        }

        @Test
        void neverExceedsOneHundredOrFallsBelowZero() {
            Zone library = zone(1, "Main Library", "Ground Floor");

            Item identical = item(ItemType.LOST, "Black laptop bag charger notebook zip pocket",
                    "Black laptop bag charger notebook zip pocket samsonite broken",
                    "Bags", library, hoursAgo(3));
            Item copy = item(ItemType.FOUND, "Black laptop bag charger notebook zip pocket",
                    "Black laptop bag charger notebook zip pocket samsonite broken",
                    "Bags", library, hoursAgo(2));

            assertThat(matchService.score(identical, copy).value()).isBetween(0, 100);
        }

        @Test
        void doesNotRewardVerbosityOverPrecision() {
            Zone library = zone(1, "Main Library", "Ground Floor");
            Item lost = item(ItemType.LOST, "Red notebook", "Small red hardback notebook",
                    "Books", library, hoursAgo(4));

            Item precise = item(ItemType.FOUND, "Red notebook", "Small red hardback notebook",
                    "Books", library, hoursAgo(3));

            // Same real overlap, buried in unrelated words.
            Item rambling = item(ItemType.FOUND, "Red notebook",
                    "Small red hardback notebook plus assorted pens rulers calculators sandwiches "
                            + "umbrella scarf gloves charger headphones textbooks folders",
                    "Books", library, hoursAgo(3));

            assertThat(matchService.score(lost, precise).value())
                    .isGreaterThan(matchService.score(lost, rambling).value());
        }
    }
}
