import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme";
import { Card } from "@/components/clay/card";

/**
 * Shared frame for sign-in, sign-up and code entry.
 *
 * The old auth screens filled half the viewport with a decorative photograph
 * that did not exist in the repository — both pages shipped a broken image. This
 * uses the clay surfaces themselves as the visual interest, so there is nothing
 * to 404.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative min-h-dvh overflow-hidden px-4 py-8">
      {/* Soft ambient shapes, purely decorative. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 -top-40 size-[28rem] rounded-pill bg-primary/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-52 -right-40 size-[32rem] rounded-pill bg-success/10 blur-3xl"
      />

      <div className="relative mx-auto flex max-w-md flex-col gap-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-clay-sm py-1 text-sm font-bold text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </Link>
          <ThemeToggle />
        </div>

        <div className="flex flex-col items-center text-center">
          <Logo className="mb-5 size-16" />
          <h1 className="font-display text-3xl font-bold text-ink">{title}</h1>
          <p className="mt-2 text-balance-pretty text-muted">{subtitle}</p>
        </div>

        <Card elevation="lg" className="p-6 sm:p-8">
          {children}
        </Card>

        {footer && <div className="text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}
