import { Medal, Trophy } from "lucide-react";
import { Avatar } from "@/components/clay/avatar";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/clay/card";
import { ErrorPanel, SkeletonRows } from "@/components/clay/feedback";
import { useLeaderboard } from "@/lib/queries";
import { cn } from "@/lib/utils";

const MEDALS = ["text-[#C9A227]", "text-[#9AA3AC]", "text-[#B07A45]"];

const HOW_POINTS_WORK = [
  { points: 25, label: "Returning an item to its owner" },
  { points: 10, label: "Completing a handover" },
  { points: 5, label: "Reporting something you found" },
  { points: 3, label: "Logging a walk-in at the desk" },
];

export default function LeaderboardPage() {
  const { data, isPending, isError, refetch } = useLeaderboard();

  if (isError) {
    return <ErrorPanel message="We could not load the leaderboard." onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-ink">
          <Trophy className="size-7 text-primary" aria-hidden="true" />
          Leaderboard
        </h1>
        <p className="mt-1 text-balance-pretty text-muted">
          A lost-and-found only works if people bother to hand things in. This is who does.
        </p>
      </header>

      {isPending ? (
        <SkeletonRows count={5} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Top members</CardTitle>
            </CardHeader>
            <CardBody className="p-0">
              {data && data.topMembers.length > 0 ? (
                <ol className="divide-y divide-line/60">
                  {data.topMembers.map((entry) => (
                    <li
                      key={entry.userId}
                      className={cn(
                        "flex items-center gap-4 px-6 py-4",
                        entry.isYou && "bg-primary-soft/40",
                      )}
                    >
                      <span className="w-8 shrink-0 text-center">
                        {entry.rank <= 3 ? (
                          <>
                            <Medal
                              className={cn("mx-auto size-6", MEDALS[entry.rank - 1])}
                              aria-hidden="true"
                            />
                            <span className="sr-only">Rank {entry.rank}</span>
                          </>
                        ) : (
                          <span className="font-display text-lg font-bold text-subtle">
                            <span className="sr-only">Rank </span>
                            {entry.rank}
                          </span>
                        )}
                      </span>

                      <Avatar name={entry.name} initials={entry.initials} />

                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-ink">
                          {entry.name}
                          {entry.isYou && (
                            <span className="ml-2 rounded-pill bg-primary px-2 py-0.5 text-[0.625rem] font-bold text-primary-fg">
                              You
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted">{entry.department}</span>
                      </span>

                      <span className="shrink-0 font-display text-xl font-bold tabular-nums text-primary-strong">
                        {entry.trustScore}
                        <span className="sr-only"> trust points</span>
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="p-8 text-center text-sm text-muted">
                  Nobody has earned points yet. Be the first — hand something in.
                </p>
              )}
            </CardBody>
          </Card>

          <div className="space-y-5">
            {data?.you && (
              <Card className="p-6 text-center">
                <p className="text-xs font-bold uppercase tracking-wide text-subtle">Your score</p>
                <p className="my-2 font-display text-5xl font-extrabold text-primary-strong">
                  {data.you.trustScore}
                </p>
                <p className="text-sm text-muted">
                  {data.you.rank > 0
                    ? `Ranked #${data.you.rank} on campus`
                    : "Hand something in to get on the board"}
                </p>
              </Card>
            )}

            {data && data.byDepartment.length > 0 && (
              <Card className="overflow-hidden">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">By department</CardTitle>
                </CardHeader>
                <CardBody className="space-y-3">
                  {data.byDepartment.slice(0, 6).map((entry, index) => {
                    const max = data.byDepartment[0].count || 1;
                    return (
                      <div key={entry.label}>
                        <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                          <span className="truncate font-semibold text-ink">{entry.label}</span>
                          <span className="shrink-0 tabular-nums text-muted">{entry.count}</span>
                        </div>
                        {/* Decorative: the numbers above are the accessible content. */}
                        <div aria-hidden="true" className="clay-well h-2.5 overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-pill",
                              index === 0 ? "bg-primary" : "bg-primary/55",
                            )}
                            style={{ width: `${Math.max(6, (entry.count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </CardBody>
              </Card>
            )}

            <Card className="p-6">
              <CardTitle className="mb-4 text-lg">How points work</CardTitle>
              <ul className="space-y-2.5">
                {HOW_POINTS_WORK.map((rule) => (
                  <li key={rule.label} className="flex items-center gap-3 text-sm">
                    <span className="grid size-9 shrink-0 place-items-center rounded-pill bg-success-soft font-bold text-success-strong">
                      +{rule.points}
                    </span>
                    <span className="text-muted">{rule.label}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
