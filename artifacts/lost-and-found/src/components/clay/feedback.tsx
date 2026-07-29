import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <Loader2 className={cn("size-5 animate-spin text-primary", className)} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * Full-panel loading state.
 *
 * Uses {@code aria-live="polite"} on the wrapper so the eventual content is
 * announced when it replaces this, rather than arriving silently.
 */
export function LoadingPanel({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20" role="status">
      <div className="clay grid size-16 place-items-center">
        <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-muted">{label}…</p>
    </div>
  );
}

/** Shaped placeholders that match the real content, so nothing jumps on load. */
export function SkeletonCard() {
  return (
    <div className="clay overflow-hidden" aria-hidden="true">
      <div className="clay-skeleton aspect-[4/3] rounded-none" />
      <div className="space-y-3 p-5">
        <div className="clay-skeleton h-5 w-3/4" />
        <div className="clay-skeleton h-4 w-full" />
        <div className="clay-skeleton h-4 w-2/3" />
      </div>
    </div>
  );
}

export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="clay-skeleton h-24 w-full" />
      ))}
    </div>
  );
}

/**
 * Nothing-here state.
 *
 * `art` takes a clay illustration and replaces the icon disc. An empty screen is
 * where a product feels most unfinished, and it is the one place a drawing earns
 * its weight — there is no content for it to compete with. The illustration is
 * always decorative: the heading and description carry the meaning, so a reader
 * who never sees it loses nothing.
 */
export function EmptyState({
  icon: Icon,
  art,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  art?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      {art ? (
        <div className="mb-6 w-44 max-w-full motion-safe:animate-float">{art}</div>
      ) : (
        Icon && (
          <div className="clay-lg mb-6 grid size-24 place-items-center">
            <Icon className="size-10 text-primary" aria-hidden="true" />
          </div>
        )
      )}
      <h2 className="mb-2 font-display text-2xl font-bold text-ink">{title}</h2>
      <p className="mb-7 max-w-sm text-balance-pretty text-muted">{description}</p>
      {action}
    </div>
  );
}

type AlertTone = "info" | "success" | "warning" | "danger";

const ALERT_STYLES: Record<AlertTone, { wrapper: string; icon: LucideIcon; iconClass: string; role: "status" | "alert" }> = {
  info: { wrapper: "bg-primary-soft text-primary-strong", icon: Info, iconClass: "text-primary", role: "status" },
  success: { wrapper: "bg-success-soft text-success-strong", icon: CheckCircle2, iconClass: "text-success", role: "status" },
  warning: { wrapper: "bg-warning-soft text-warning-strong", icon: AlertTriangle, iconClass: "text-warning", role: "status" },
  danger: { wrapper: "bg-danger-soft text-danger-strong", icon: XCircle, iconClass: "text-danger", role: "alert" },
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const style = ALERT_STYLES[tone];
  const Icon = style.icon;

  return (
    // Errors use role="alert" (assertive) because they block progress; the
    // rest are polite so they never interrupt what a user is reading.
    <div
      role={style.role}
      className={cn("flex gap-3 rounded-clay-sm p-4 text-sm", style.wrapper, className)}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", style.iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-bold">{title}</p>}
        <div className="text-balance-pretty leading-relaxed [&_p+p]:mt-2">{children}</div>
      </div>
    </div>
  );
}

/** Recoverable failure with a retry affordance. */
export function ErrorPanel({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="clay mx-auto max-w-md p-8 text-center" role="alert">
      <div className="mx-auto mb-5 grid size-16 place-items-center rounded-pill bg-danger-soft">
        <AlertTriangle className="size-7 text-danger" aria-hidden="true" />
      </div>
      <h2 className="mb-2 font-display text-xl font-bold text-ink">{title}</h2>
      <p className="mb-6 text-balance-pretty text-sm text-muted">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="h-11 rounded-clay-sm bg-primary px-6 font-bold text-primary-fg shadow-clay transition hover:-translate-y-0.5 hover:shadow-clay-lg active:translate-y-px active:shadow-clay-pressed"
        >
          Try again
        </button>
      )}
    </div>
  );
}
