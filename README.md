# CampusGuard

Campus property recovery. Students report what they lost or found, the system does
the searching, and handovers complete with a one-time code that proves the exchange
actually happened.

Built as a single deployable: a Spring Boot service that serves both the API and the
React application from the same origin.

---

## Run it

```bash
# Terminal 1 — the API and the database (H2, in memory, no setup)
cd backend-java
mvn spring-boot:run

# Terminal 2 — the frontend, proxying /api to :8080
pnpm install
pnpm --filter @campusguard/web dev
```

Open <http://localhost:5173>. Or build once and let the backend serve everything from
<http://localhost:8080>:

```bash
pnpm --filter @campusguard/web build   # emits into backend-java/src/main/resources/static
cd backend-java && mvn spring-boot:run
```

### Demo accounts

A campus is seeded on first start, with a live match already waiting.

**You do not need to type any of this.** The sign-in screen lists every seeded account
under "Or try it instantly" — one tap signs you in.

Password for all of them: `campus1234`.

| Account | Role | What to look at |
|---|---|---|
| `priya@demo.edu` | Student | Reported a found bag; claims land here for her decision |
| `jonas@demo.edu` | Student | Lost that bag; **Matches** shows the pairing at 82% |
| `admin@demo.edu` | Administrator | Dashboard, disputes, audit log |
| `desk@demo.edu` | Desk staff | Walk-in intake with printable tag codes |
| `leila@demo.edu`, `sam@demo.edu` | Student, faculty | Ordinary members |

The list comes from `GET /api/demo-accounts`, which returns **an empty array** unless
`campusguard.seed-demo` is on — the prod profile pins it off as a literal, not as an
environment placeholder, so `SEED_DEMO=true` cannot switch it on in production. With no
accounts the sign-in screen renders no such section at all. Turn the seed off locally
with `SEED_DEMO=false`.

---

## How the product works

### Reporting and matching

Every report is scored against every open counterpart on category, description
keywords, campus location and timing. Anything convincing is pushed to both parties
immediately — nobody has to scroll a feed of four hundred umbrellas.

Scoring is a transparent weighted sum out of 100 rather than a model, so each
suggestion can be explained ("same category, descriptions line up closely, same
campus location"), it is unit-testable, and it needs no API key. See
[`MatchService`](backend-java/src/main/java/com/collegeconnect/backend/service/MatchService.java);
`SEMANTIC UPGRADE` marks the single seam where embeddings would slot in.

### The handover

The part worth understanding, because the two roles are not who you would guess.

**The owner receives the code. The holder types it in.** Which party that is depends on
the report:

| Report type | Reporter | Claimant | Gets the code | Enters the code |
|---|---|---|---|---|
| **Found** — reporter picked it up | holder | owner | claimant | reporter |
| **Lost** — reporter is the owner | owner | holder | reporter | claimant |

That ordering is what makes the code mean something: only the person controlling the
owner's verified account could have received it, so entering it proves the holder
physically met the right person. The interface names both people explicitly
("Jonas Weber receives the code. Priya Nair, who is holding the item, enters it"),
because "the other party" would be genuinely ambiguous.

Codes are SHA-256 hashed, expire in 15 minutes, are single-use, and refer the claim to
administrators after five wrong attempts.

### Disputes

Either party can escalate. The claim freezes — no code can be issued or used — and
administrators see both statements, the full conversation, and a timestamped record of
every action. Nothing about a dispute is decided from memory.

### Retention

Items age on a schedule: `ACTIVE → AGING → UNCLAIMED → ARCHIVED`. Universities have
retention duties before anything can be donated or disposed of, and the audit trail is
what makes the eventual disposal defensible.

---

## Architecture

```
backend-java/          Spring Boot 3.2 · Java 21 · JPA · Flyway
  controller/          HTTP only — no business logic
  service/             Business logic, transaction boundaries
  repository/          Spring Data, entity graphs, batched counts
  model/               JPA entities and enums
  dto/                 Java records in, Java records out
  security/            JWT filter, CSRF, rate limiting
  db/migration/        Versioned SQL, one set for H2 and PostgreSQL

artifacts/lost-and-found/   React 19 · Vite 7 · Tailwind 4 · TanStack Query
  components/clay/     Design-system primitives
  components/app/      Application components
  pages/               Route components
  lib/                 API client, query hooks, STOMP realtime
```

**One service, not two.** The frontend builds into the backend's static resources.
This is deliberate: a split deployment forces cross-site cookies and a permissive CORS
policy, which is what previously broke authentication in production and pushed the
session token into `localStorage` where any injected script could read it. Same origin
removes the entire class of problem.

**Real-time over STOMP.** Claims, messages and matches arrive over a WebSocket. The
session cookie authenticates the handshake, so there is no token to place in a frame
and none to leak. Notifications are persisted before broadcast, so someone offline at
send time still finds them waiting.

**Flyway owns the schema.** Hibernate is set to `ddl-auto: none` — it neither creates
nor validates, so a dialect-level type disagreement can never take the application down
at boot. Migrations are written against the intersection of PostgreSQL and H2 in
PostgreSQL mode, so one set serves both.

---

## Security

| Control | Where |
|---|---|
| Roles are server-assigned; registration cannot request one | `AuthService.register` |
| Campus membership is an exact email-domain match against a registered org | `AuthService.findOrganization` |
| Session in an HttpOnly, SameSite=Lax cookie — not `localStorage` | `AuthController.buildCookie` |
| CSRF double-submit token on every state-changing request | `SecurityConfig` |
| Token-bucket rate limits on auth, codes and writes | `RateLimitFilter` |
| Handover codes: `SecureRandom`, hashed, expiring, attempt-capped | `ClaimService`, `CodeGenerator` |
| Failed-attempt counters committed outside the caller's transaction | `AttemptRecorder` |
| Uploads validated by magic bytes, not the declared MIME type | `StorageService` |
| Tenant isolation — cross-campus ids resolve to 404, not 403 | every service |
| Startup refuses unsafe production configuration | `AppProperties.validate` |

`AttemptRecorder` deserves a note. Incrementing the counter and then throwing the
exception that reports the failure rolls the increment back — so the lockout never
fires and the code stays enumerable however many limits the code appears to impose. The
counter is therefore committed in its own transaction. This was found by a test, not by
review.

---

## Tests

```bash
cd backend-java && mvn test                        # 51 tests
pnpm --filter @campusguard/web test                # 41 tests
```

Backend covers the full claim lifecycle, every authorisation boundary, brute-force
lockout, dispute resolution, contact-detail staging, URL resolution, the demo-account
gate, and the match scorer. Frontend covers the API client, component and page
accessibility via axe in both themes, heading order, tab order, keyboard interaction,
the illustration set's SVG id isolation, and a contrast guard on generated avatar
colours.

One limit worth stating plainly: the frontend tests run in jsdom, which computes no
layout and paints nothing, so **axe's colour-contrast rule cannot run there**. Static
contrast is covered instead by the measured ratio recorded against every token in
`index.css`, and by `contrast.test.ts` for the colours generated in JavaScript.

CI additionally runs the backend suite against a real PostgreSQL container, because
local development is on H2 and a dialect difference should not first appear on a deploy.

---

## Accessibility

Target is WCAG 2.2 AA, and the design was built around one rule:

> **Shadow carries depth. Colour and text carry meaning.**

Claymorphism normally fails audits because it expresses hierarchy and state entirely
through soft low-contrast shadow — which has no guaranteed contrast ratio and vanishes
in forced-colors mode. Here every status shows a word and an icon, not just a hue; no
state is signalled by elevation alone; focus is a 3px ring with an offset in the page
colour; and a `forced-colors` block restores real borders.

Two border tokens exist for the same reason. `--border` is decorative — hairlines inside
a card, where nothing is being identified. `--border-strong` is a **control boundary**
and is held to 3:1 against every surface a field can sit on. Inputs previously drew their
edge with `border-transparent` and relied on the inset shadow alone, which failed SC
1.4.11 while every automated pass stayed green: axe does not evaluate box-shadow, so
nothing could flag it.

The illustrations are SVG, not WebGL — they inherit the theme tokens, cost about two
kilobytes each, print, and stay sharp at any density. They are decorative by default:
`aria-hidden`, out of the tab order, and never the only thing carrying a meaning.

Verified with axe across the application in both themes, plus keyboard-only navigation,
390px viewport, and a tap-target sweep.

---

## Configuration

Copy `.env.example`. Nothing is required locally. In the `prod` profile the application
**refuses to start** if `JWT_SECRET` is unset, `JWT_SECURE_COOKIE` is false, or
`ALLOWED_ORIGINS` is `*` — each corresponds to a way this application has previously
been deployed broken.

Email runs in `console` mode by default: verification codes are logged and returned
through the API so the whole flow is exercisable with no SMTP account. Set `SMTP_*` and
`MAIL_MODE=smtp` for real delivery; no code changes.

---

## Deploying

```bash
docker build -t campusguard .
docker run -p 8080:8080 \
  -e SPRING_PROFILES_ACTIVE=prod \
  -e JWT_SECRET="$(openssl rand -base64 48)" \
  -e JWT_SECURE_COOKIE=true \
  -e DATABASE_URL=jdbc:postgresql://host:5432/campusguard \
  -e DATABASE_USERNAME=campusguard \
  -e DATABASE_PASSWORD=... \
  campusguard
```

`render.yaml` deploys the same image as one web service plus a managed PostgreSQL
database. Health probes are at `/actuator/health/liveness` and `/actuator/health/readiness`;
readiness only passes once Flyway has finished and the datasource is answering.

**Rollback**: deploy the previous image tag. Migrations are additive — no `V*` file
drops a column or a table — so an older build runs against a newer schema. Restoring a
database snapshot is only needed if a future migration becomes destructive.

**First campus**: the seeded `Demo University` (`demo.edu`) exists so a fresh install is
usable. For a real deployment, insert your organisation row with your own email domain
and either delete the demo row or leave it inactive.

---

## Adding a campus

Tenancy is keyed on the verified email domain. One row, and everyone with that domain
can register:

```sql
INSERT INTO organizations (name, slug, email_domain, retention_days, desk_location, active)
VALUES ('Oakwood University', 'oakwood', 'oakwood.ac.uk', 90,
        'Library Building, Room 14', TRUE);
```

Then add its zones — structured locations are what make the loss heatmap and
match-by-proximity work.
