package com.collegeconnect.backend.service;

import com.collegeconnect.backend.config.AppProperties;
import com.collegeconnect.backend.model.*;
import com.collegeconnect.backend.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;

/**
 * Optional local fixture data: a handful of accounts and item reports, used by the
 * integration test suite and available to a developer who wants sample data on
 * their own machine.
 *
 * <p>Off by default everywhere. Runs only when {@code campusguard.seed-demo} is
 * explicitly set to true — the test profile turns it on for fixtures; the prod
 * profile pins it off as a literal, not as an environment placeholder, so it can
 * never be switched on in a real deployment. Also only runs when the database has
 * no users, so a restart never duplicates or overwrites real data.
 *
 * <p>The whole seed is one transaction. Entities handed to the match engine carry
 * lazy associations, and those can only be resolved while the persistence session
 * is still open.
 */
@Service
public class DemoDataSeeder {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    /** Meets the 10-character minimum; printed at startup for local use only. */
    public static final String DEMO_PASSWORD = "campus1234";

    private final AppProperties props;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final ZoneRepository zoneRepository;
    private final ItemRepository itemRepository;
    private final PasswordEncoder passwordEncoder;
    private final MatchService matchService;

    public DemoDataSeeder(AppProperties props,
                          OrganizationRepository organizationRepository,
                          UserRepository userRepository,
                          ZoneRepository zoneRepository,
                          ItemRepository itemRepository,
                          PasswordEncoder passwordEncoder,
                          MatchService matchService) {
        this.props = props;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
        this.zoneRepository = zoneRepository;
        this.itemRepository = itemRepository;
        this.passwordEncoder = passwordEncoder;
        this.matchService = matchService;
    }

    @Transactional
    public void seedIfEmpty() {
        if (!props.isSeedDemo()) return;
        if (userRepository.count() > 0) {
            log.debug("Demo seed skipped: users already exist.");
            return;
        }

        Organization org = organizationRepository.findBySlug("demo-university").orElse(null);
        if (org == null) {
            log.warn("Demo seed skipped: the demo-university organisation is missing.");
            return;
        }

        List<Zone> zones = zoneRepository
                .findByOrganizationIdAndActiveTrueOrderByBuildingAscNameAsc(org.getId());
        if (zones.isEmpty()) {
            log.warn("Demo seed skipped: no zones configured.");
            return;
        }

        String hash = passwordEncoder.encode(DEMO_PASSWORD);

        user(org, "Dr Anita Rao", "admin@demo.edu", hash, Role.ADMIN, "Student Services", 0);
        User staff = user(org, "Marcus Bell", "desk@demo.edu", hash, Role.STAFF, "Facilities", 18);
        User priya = user(org, "Priya Nair", "priya@demo.edu", hash, Role.STUDENT, "Computer Science", 45);
        User jonas = user(org, "Jonas Weber", "jonas@demo.edu", hash, Role.STUDENT, "Mechanical Engineering", 30);
        User leila = user(org, "Leila Haddad", "leila@demo.edu", hash, Role.STUDENT, "Biology", 25);
        User sam = user(org, "Sam Okafor", "sam@demo.edu", hash, Role.FACULTY, "Physics", 10);

        Zone library2 = zoneByName(zones, "Second Floor Study");
        Zone libraryGround = zoneByName(zones, "Ground Floor");
        Zone gym = zoneByName(zones, "Gymnasium");
        Zone foodCourt = zoneByName(zones, "Food Court");
        Zone lectureA = zoneByName(zones, "Lecture Theatre A");
        Zone busStop = zoneByName(zones, "Bus Stop");
        Zone desk = zones.stream()
                .filter(z -> Boolean.TRUE.equals(z.getIsDesk()))
                .findFirst()
                .orElse(zones.get(0));

        // A deliberately strong pair, so the match engine has something to show
        // on the very first login rather than an empty Matches screen.
        item(org, jonas, ItemType.LOST, "Black leather laptop bag",
                "Black Samsonite laptop bag with a broken zip pull on the front pocket. "
                        + "Contains a grey charger and a blue notebook with mechanical drawings.",
                "Bags", "Second floor, near the printers", library2, hoursAgo(30), null);

        item(org, priya, ItemType.FOUND, "Black laptop bag left by the printers",
                "Found a black laptop bag with a broken zipper on the small front pocket. "
                        + "There is a charger and a notebook inside. Nothing handed out yet.",
                "Bags", "Library second floor study area", library2, hoursAgo(26), null);

        item(org, leila, ItemType.FOUND, "Silver water bottle with stickers",
                "Insulated silver bottle covered in band stickers, slightly dented at the base. "
                        + "Left on a bench outside the gym changing rooms.",
                "Other", "Bench outside the changing rooms", gym, hoursAgo(50), null);

        item(org, sam, ItemType.LOST, "Prescription glasses in a red case",
                "Thin gold-rimmed prescription glasses inside a hard red case with a cracked hinge. "
                        + "Last had them during the Thursday morning lecture.",
                "Accessories", "Front rows of the lecture theatre", lectureA, hoursAgo(70), null);

        item(org, priya, ItemType.LOST, "Student ID card — P. Nair",
                "Campus ID card in the name P. Nair, student number ending 4471. "
                        + "Probably dropped somewhere between the food court and the bus stop.",
                "ID Cards", "Between the food court and the bus stop", foodCourt, hoursAgo(8), null);

        Item deskItem = item(org, staff, ItemType.FOUND, "Set of keys on a red lanyard",
                "Four keys on a red lanyard with a small bottle-opener keyring.\n\n"
                        + "Handed in at the desk by: anonymous student",
                "Keys", "Handed in at the lost & found desk", desk, hoursAgo(20), staff);
        deskItem.setTagCode("K7R2QM");
        itemRepository.save(deskItem);

        item(org, jonas, ItemType.FOUND, "Wireless earbuds case, white",
                "Small white charging case for wireless earbuds, no earbuds inside. "
                        + "Found under a seat at the bus stop shelter.",
                "Electronics", "Bus stop shelter, under the bench", busStop, hoursAgo(4), null);

        item(org, leila, ItemType.LOST, "Biology lab coat, name tag inside",
                "White lab coat, size medium, with 'L. Haddad' written on the inside collar tag. "
                        + "Left it hanging in the library after a study session.",
                "Clothing", "Ground floor coat hooks", libraryGround, hoursAgo(96), null);

        // Still inside the transaction, so the lazy reporter/zone/organization
        // associations the scorer reads are resolvable.
        itemRepository.findAll().forEach(matchService::refreshMatchesFor);

        log.info("""

                ╭───────────────────────────────────────────────────────────────╮
                │  CampusGuard demo data ready                                  │
                │                                                               │
                │  Sign in with any of these — password: {}             │
                │                                                               │
                │    admin@demo.edu   Administrator (dashboard, disputes)       │
                │    desk@demo.edu    Desk staff (walk-in intake)               │
                │    priya@demo.edu   Student — reported a likely match         │
                │    jonas@demo.edu   Student — has a match waiting             │
                │    leila@demo.edu   Student                                   │
                │    sam@demo.edu     Faculty                                   │
                │                                                               │
                │  Disable with SEED_DEMO=false                                 │
                ╰───────────────────────────────────────────────────────────────╯""", DEMO_PASSWORD);
    }

    private User user(Organization org, String name, String email, String passwordHash,
                      Role role, String department, int trustScore) {
        User user = new User();
        user.setOrganization(org);
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordHash);
        user.setRole(role);
        user.setDepartment(department);
        user.setTrustScore(trustScore);
        user.setEmailVerified(true);
        return userRepository.save(user);
    }

    private Item item(Organization org, User reporter, ItemType type, String title, String description,
                      String category, String location, Zone zone, Instant occurredAt, User loggedByStaff) {
        Item item = new Item();
        item.setOrganization(org);
        item.setReportedBy(reporter);
        item.setLoggedByStaff(loggedByStaff);
        item.setType(type);
        item.setTitle(title);
        item.setDescription(description);
        item.setCategory(category);
        item.setLocation(location);
        item.setZone(zone);
        item.setOccurredAt(occurredAt);
        item.setStatus(ItemStatus.ACTIVE);
        item.setSearchText((title + " " + description + " " + category + " " + location)
                .toLowerCase(Locale.ROOT));
        return itemRepository.save(item);
    }

    private Zone zoneByName(List<Zone> zones, String name) {
        return zones.stream()
                .filter(z -> z.getName().equalsIgnoreCase(name))
                .findFirst()
                .orElse(zones.get(0));
    }

    private Instant hoursAgo(int hours) {
        return Instant.now().minus(Duration.ofHours(hours));
    }
}
