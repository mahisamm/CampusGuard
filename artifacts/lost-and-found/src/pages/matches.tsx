import { ArrowRight, Sparkles, X } from "lucide-react";
import { Link } from "wouter";
import { CategoryPlaceholder } from "@/components/app/item-card";
import { ItemTypeBadge } from "@/components/clay/badge";
import { Button } from "@/components/clay/button";
import { Card } from "@/components/clay/card";
import { EmptyState, ErrorPanel, SkeletonRows } from "@/components/clay/feedback";
import { ClaySearchScene } from "@/components/clay/clay-3d";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { useDismissMatch, useMatches } from "@/lib/queries";
import type { Match } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";

/** Human wording for the scorer's internal reason codes. */
const REASON_LABELS: Record<string, string> = {
  category: "Same category",
  "similar-category": "Related category",
  "strong-keywords": "Descriptions line up closely",
  keywords: "Some matching words",
  "same-place": "Same campus location",
  "same-building": "Same building",
  nearby: "Nearby location",
  "same-timeframe": "Within a couple of days",
  "close-in-time": "Within a week",
  "timing-conflict": "Timing does not line up",
};

const CONFIDENCE_STYLES: Record<Match["confidence"], string> = {
  "very likely": "bg-success-soft text-success-strong",
  likely: "bg-success-soft text-success-strong",
  possible: "bg-warning-soft text-warning-strong",
  weak: "bg-sunken text-muted",
};

export default function MatchesPage() {
  const { data, isPending, isError, refetch } = useMatches();
  const dismiss = useDismissMatch();
  const toast = useToast();

  if (isError) {
    return <ErrorPanel message="We could not load your matches." onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-ink">
          <Sparkles className="size-7 text-primary" aria-hidden="true" />
          Matches
        </h1>
        <p className="mt-1 text-balance-pretty text-muted">
          Every report you file is scored against everything else on campus — description, category,
          place and timing. These came out convincing.
        </p>
      </header>

      {isPending ? (
        <SkeletonRows count={2} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          art={<ClaySearchScene />}
          title="No matches right now"
          description="Nothing on campus currently looks like one of your reports. We will alert you the moment something does — you do not need to keep checking."
          action={
            <Button asChild>
              <Link href="/report">Report another item</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-5">
          {data.map((match) => (
            <li key={match.id}>
              <Card elevation="md" className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 bg-primary-soft/40 px-5 py-3">
                  <span
                    className={cn(
                      "rounded-pill px-3 py-1.5 text-xs font-bold capitalize",
                      CONFIDENCE_STYLES[match.confidence],
                    )}
                  >
                    {match.confidence} · {match.score}% confidence
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      try {
                        await dismiss.mutateAsync(match.id);
                        toast.info("Suggestion dismissed", "We will not show this pairing again.");
                      } catch (error) {
                        toast.error(
                          "Could not dismiss suggestion",
                          error instanceof ApiError ? error.message : undefined,
                        );
                      }
                    }}
                  >
                    <X aria-hidden="true" />
                    Not it
                  </Button>
                </div>

                <div className="grid gap-4 p-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                  <MatchSide item={match.yourItem} caption="Your report" />

                  <div
                    aria-hidden="true"
                    className="mx-auto grid size-10 place-items-center rounded-pill bg-primary text-primary-fg shadow-clay-sm"
                  >
                    <ArrowRight className="size-5" />
                  </div>

                  <MatchSide item={match.otherItem} caption="Possible match" highlight />
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-line/60 px-5 py-4">
                  <span className="text-xs font-bold uppercase tracking-wide text-subtle">
                    Why
                  </span>
                  {match.reasons.map((reason) => (
                    <span
                      key={reason}
                      className="rounded-pill bg-sunken px-2.5 py-1 text-xs font-semibold text-muted"
                    >
                      {REASON_LABELS[reason] ?? reason}
                    </span>
                  ))}
                  <Button asChild size="sm" className="ml-auto">
                    <Link href={`/item/${match.otherItem.id}`}>
                      Open the match
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MatchSide({
  item,
  caption,
  highlight = false,
}: {
  item: Match["yourItem"];
  caption: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-clay p-3",
        highlight ? "bg-primary-soft/50" : "bg-sunken/60",
      )}
    >
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-clay-sm bg-surface shadow-clay-sm">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <CategoryPlaceholder category={item.category} className="bg-transparent" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="mb-1 flex items-center gap-2">
          <span className="text-[0.6875rem] font-bold uppercase tracking-wide text-subtle">
            {caption}
          </span>
          <ItemTypeBadge type={item.type} size="sm" />
        </span>
        <span className="block truncate font-bold text-ink">{item.title}</span>
        <span className="block truncate text-xs text-muted">
          {item.zoneLabel ?? item.location} · <time dateTime={item.createdAt}>{relativeTime(item.createdAt)}</time>
        </span>
      </span>
    </div>
  );
}
