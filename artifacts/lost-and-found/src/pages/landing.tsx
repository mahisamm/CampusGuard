import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  KeyRound,
  Scale,
  Sparkles,
  Zap,
} from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
import { Link } from "wouter";
import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme";
import { Button } from "@/components/clay/button";
import { Card } from "@/components/clay/card";
import {
  ClayBackpack,
  ClayBooks,
  ClayBottle,
  ClayCoffee,
  ClayGraduationCap,
  ClayHandoverScene,
  ClayHeadphones,
  ClayHeroScene,
  ClayIdCard,
  ClayKeys,
  ClaySearchScene,
  ClayUmbrella,
  type ClayObjectProps,
  type ClayTone,
} from "@/components/clay/clay-3d";
import { CountUp, Reveal, TiltCard } from "@/lib/motion";

const FEATURES = [
  {
    icon: Sparkles,
    title: "It finds the match for you",
    body: "Every lost report is scored against every item handed in — on description, category, place and timing. Nobody has to scroll through four hundred umbrellas.",
  },
  {
    icon: KeyRound,
    title: "Handovers that can be proven",
    body: "A single-use code goes to the owner and is entered by whoever is holding the item. It expires, it locks after five wrong tries, and the exchange is on the record.",
  },
  {
    icon: Zap,
    title: "Live, not on a refresh",
    body: "Claims, messages and matches arrive the moment they happen. No polling, no wondering whether the page is current.",
  },
  {
    icon: ClipboardList,
    title: "The desk is part of it",
    body: "Staff log walk-in items on a finder's behalf and print a tag code, so the shelf behind the counter is visible in the same system as everything else.",
  },
  {
    icon: Scale,
    title: "Disputes end in evidence",
    body: "Either party can escalate. The claim freezes and administrators see both accounts, the full message history and a timestamped record of every action.",
  },
  {
    icon: BarChart3,
    title: "Numbers facilities can act on",
    body: "Where losses cluster, what goes missing, how long recovery takes. Enough to justify a drop box on the second floor of the library.",
  },
];

/**
 * The three steps, each anchored by an object rather than an icon.
 *
 * A drawing of the thing being described is easier to hold in mind than a glyph,
 * and it is what makes the page feel like it was built for a campus rather than
 * adapted from a generic template.
 */
const STEPS: { art: (props: ClayObjectProps) => ReactElement; tone: ClayTone; title: string; body: string }[] = [
  {
    art: ClayBackpack,
    tone: "violet",
    title: "Say what happened",
    body: "Thirty seconds, one photo if you have one. Where you were and roughly when is enough for the matcher to work with.",
  },
  {
    art: ClaySearchSceneAsObject,
    tone: "sky",
    title: "It does the looking",
    body: "Your report is scored against everything already handed in, and against everything handed in after it. You get told; you do not go hunting.",
  },
  {
    art: ClayKeys,
    tone: "honey",
    title: "Meet, and prove it",
    body: "A one-time code closes the loop. Both people leave with a record that the right item went to the right person.",
  },
];

/** Wraps the search scene so it satisfies the same prop shape as an object. */
function ClaySearchSceneAsObject({ className }: ClayObjectProps) {
  return <ClaySearchScene className={className} />;
}

/** Objects scattered behind the hero. Decorative, and drifting on odd cycles. */
const AMBIENT: { art: (props: ClayObjectProps) => ReactElement; tone: ClayTone; className: string; delay: number }[] = [
  { art: ClayGraduationCap, tone: "sky", className: "left-[3%] top-[12%] size-16 sm:size-20", delay: 0 },
  { art: ClayCoffee, tone: "sand", className: "right-[5%] top-[8%] size-14 sm:size-20", delay: 1.4 },
  { art: ClayBooks, tone: "coral", className: "left-[8%] bottom-[16%] size-16 sm:size-24", delay: 2.6 },
  { art: ClayUmbrella, tone: "coral", className: "right-[7%] bottom-[20%] size-16 sm:size-24", delay: 0.8 },
  { art: ClayHeadphones, tone: "mint", className: "left-[16%] top-[46%] hidden size-16 lg:block", delay: 3.4 },
  { art: ClayBottle, tone: "mint", className: "right-[15%] top-[44%] hidden size-14 lg:block", delay: 2.0 },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <div className="flex items-center gap-3">
          <Logo className="size-11" />
          <span className="font-display text-xl font-bold text-ink">CampusGuard</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle className="hidden sm:inline-flex" />
          <Button asChild variant="ghost" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/register">Get started</Link>
          </Button>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        {/* ---- hero ------------------------------------------------------ */}
        <section className="relative py-12 text-center sm:py-16">
          {/* Ambient objects sit behind the text and never take pointer events,
              so they cannot swallow a tap meant for the call to action. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            {AMBIENT.map(({ art: Art, tone, className, delay }, index) => (
              <span
                key={index}
                className={`absolute ${className} opacity-70 motion-safe:animate-drift`}
                style={{ "--float-delay": `${delay}s` } as CSSProperties}
              >
                <Art tone={tone} />
              </span>
            ))}
          </div>

          <p className="mb-6 inline-flex items-center gap-2 rounded-pill bg-success-soft px-4 py-2 text-sm font-bold text-success-strong">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full rounded-pill bg-success opacity-70 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2 rounded-pill bg-success" />
            </span>
            Built for campuses, one deployment per university
          </p>

          <h1 className="mx-auto max-w-4xl text-balance-pretty font-display text-4xl font-bold leading-[1.08] tracking-tight text-ink sm:text-6xl">
            Lost property, returned{" "}
            <span className="text-primary-strong">before anyone gives up looking</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-balance-pretty text-lg leading-relaxed text-muted">
            A campus recovery system, not a noticeboard. Report what you lost or found, let the
            matcher do the searching, and complete the handover with a code that proves it happened.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link href="/register">
                Join your campus
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary" className="w-full sm:w-auto">
              <Link href="/login">I already have an account</Link>
            </Button>
          </div>

          <p className="mt-5 text-sm text-subtle">
            Registration is restricted to verified campus email addresses.
          </p>

          {/* The product in one picture: things handed in, waiting to go back. */}
          <div className="mx-auto mt-12 max-w-lg">
            <ClayHeroScene />
          </div>
        </section>

        {/* ---- how it works ---------------------------------------------- */}
        <section aria-labelledby="steps-heading" className="py-10">
          <h2 id="steps-heading" className="mb-10 text-center font-display text-3xl font-bold text-ink">
            Three steps, and you are done
          </h2>

          <ol className="grid gap-6 sm:grid-cols-3">
            {STEPS.map(({ art: Art, tone, title, body }, index) => (
              <Reveal key={title} as="li" delay={index * 110}>
                <TiltCard className="h-full">
                  <Card className="flex h-full flex-col items-center p-6 text-center">
                    <span className="mb-4 grid size-28 place-items-center">
                      <Art tone={tone} float delay={index * 0.5} />
                    </span>
                    {/* The number is content, not decoration — it is the only
                        thing that conveys ordering to a screen reader, since an
                        <ol> is presentational here without it. */}
                    <span className="mb-2 grid size-7 place-items-center rounded-pill bg-primary-soft font-display text-sm font-bold text-primary-strong">
                      {index + 1}
                    </span>
                    <h3 className="mb-2 font-display text-lg font-bold text-ink">{title}</h3>
                    <p className="text-balance-pretty text-sm leading-relaxed text-muted">{body}</p>
                  </Card>
                </TiltCard>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* ---- what it does ---------------------------------------------- */}
        <section aria-labelledby="features-heading" className="py-10">
          <h2
            id="features-heading"
            className="mb-10 text-center font-display text-3xl font-bold text-ink"
          >
            What it actually does
          </h2>

          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }, index) => (
              <Reveal key={title} as="li" delay={(index % 3) * 90}>
                <Card className="h-full p-6 transition-transform duration-300 motion-safe:hover:-translate-y-1">
                  <span className="mb-5 grid size-12 place-items-center rounded-clay-sm bg-primary-soft">
                    <Icon className="size-6 text-primary-strong" aria-hidden="true" />
                  </span>
                  <h3 className="mb-2 font-display text-lg font-bold text-ink">{title}</h3>
                  <p className="text-balance-pretty text-sm leading-relaxed text-muted">{body}</p>
                </Card>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* ---- the proof ------------------------------------------------- */}
        <section aria-labelledby="proof-heading" className="py-10">
          <Card elevation="lg" className="overflow-hidden p-8 sm:p-12">
            <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
              <div>
                <h2
                  id="proof-heading"
                  className="mb-4 font-display text-2xl font-bold text-ink sm:text-3xl"
                >
                  The handover is the whole point
                </h2>
                <p className="mb-6 text-balance-pretty leading-relaxed text-muted">
                  Anyone can post a photo of a lost bag. What a campus actually needs is proof that
                  the right person got it back — a code the owner receives and the holder types in,
                  expiring, single-use, and written to a record nobody can quietly edit later.
                </p>

                <dl className="grid grid-cols-3 gap-4">
                  {[
                    { value: 15, suffix: " min", label: "Code lifetime" },
                    { value: 5, suffix: "", label: "Tries before lockout" },
                    { value: 100, suffix: "%", label: "Actions recorded" },
                  ].map(({ value, suffix, label }) => (
                    <div key={label} className="clay-well px-3 py-4 text-center">
                      <dt className="sr-only">{label}</dt>
                      <dd>
                        <span className="block font-display text-2xl font-bold text-primary-strong">
                          <CountUp value={value} suffix={suffix} />
                        </span>
                        <span className="mt-1 block text-xs font-semibold text-muted">{label}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="mx-auto w-full max-w-sm">
                <ClayHandoverScene />
              </div>
            </div>
          </Card>
        </section>

        {/* ---- get started ------------------------------------------------ */}
        <section className="mt-8">
          <Card elevation="lg" className="p-8 text-center sm:p-12">
            <span className="mx-auto mb-5 grid size-20 place-items-center">
              <ClayIdCard tone="sky" float />
            </span>
            <h2 className="mb-3 font-display text-2xl font-bold text-ink sm:text-3xl">
              Ready when you are
            </h2>
            <p className="mx-auto mb-8 max-w-xl text-balance-pretty text-muted">
              Sign up with your campus email and report what you lost or found — the match
              engine takes it from there.
            </p>
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/register">
                  Create an account
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
          </Card>
        </section>
      </main>

      <footer className="border-t border-line/60 py-8">
        <p className="text-center text-sm text-subtle">
          CampusGuard — campus property recovery.
        </p>
      </footer>
    </div>
  );
}
