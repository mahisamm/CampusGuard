import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  KeyRound,
  Scale,
  Sparkles,
  Zap,
} from "lucide-react";
import { Link } from "wouter";
import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme";
import { Button } from "@/components/clay/button";
import { Card } from "@/components/clay/card";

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
        <section className="py-14 text-center sm:py-20">
          <p className="mb-6 inline-flex items-center gap-2 rounded-pill bg-success-soft px-4 py-2 text-sm font-bold text-success-strong">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full rounded-pill bg-success opacity-70 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2 rounded-pill bg-success" />
            </span>
            Built for campuses, one deployment per university
          </p>

          <h1 className="mx-auto max-w-4xl text-balance-pretty font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-6xl">
            Lost property, returned{" "}
            <span className="text-primary-strong">before anyone gives up looking</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-balance-pretty text-lg leading-relaxed text-muted">
            A campus recovery system, not a noticeboard. Report what you lost or found, let the
            matcher do the searching, and complete the handover with a code that proves it happened.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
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

          <p className="mt-6 text-sm text-subtle">
            Registration is restricted to verified campus email addresses.
          </p>
        </section>

        <section aria-labelledby="features-heading" className="py-8">
          <h2
            id="features-heading"
            className="mb-10 text-center font-display text-3xl font-bold text-ink"
          >
            What it actually does
          </h2>

          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title}>
                <Card className="h-full p-6">
                  <span className="mb-5 grid size-12 place-items-center rounded-clay-sm bg-primary-soft">
                    <Icon className="size-6 text-primary-strong" aria-hidden="true" />
                  </span>
                  <h3 className="mb-2 font-display text-lg font-bold text-ink">{title}</h3>
                  <p className="text-balance-pretty text-sm leading-relaxed text-muted">{body}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16">
          <Card elevation="lg" className="p-8 text-center sm:p-12">
            <h2 className="mb-3 font-display text-2xl font-bold text-ink sm:text-3xl">
              Trying it out?
            </h2>
            <p className="mx-auto mb-8 max-w-xl text-balance-pretty text-muted">
              A demo campus is seeded with people, items and a live match already waiting. Sign in as{" "}
              <code className="rounded-clay-sm bg-sunken px-2 py-1 font-mono text-sm text-ink">
                priya@demo.edu
              </code>{" "}
              with the password{" "}
              <code className="rounded-clay-sm bg-sunken px-2 py-1 font-mono text-sm text-ink">
                campus1234
              </code>
              .
            </p>
            <Button asChild size="lg">
              <Link href="/login">Open the demo</Link>
            </Button>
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
