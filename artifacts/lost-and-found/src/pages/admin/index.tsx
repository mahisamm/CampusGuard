import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  Clock,
  Flag,
  Lightbulb,
  Package,
  Scale,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "wouter";
import { Avatar } from "@/components/clay/avatar";
import { ClaimStatusBadge, ItemStatusBadge, ItemTypeBadge } from "@/components/clay/badge";
import { Button } from "@/components/clay/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/clay/card";
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/clay/dialog";
import { Alert, ErrorPanel, SkeletonRows } from "@/components/clay/feedback";
import { CharacterCount, Field, Select, Textarea } from "@/components/clay/field";
import { Segmented } from "@/components/clay/segmented";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import {
  useAdminAnalytics,
  useAdminAudit,
  useAdminClaims,
  useAdminDisputes,
  useAdminItems,
  useAdminMembers,
  useAdminStats,
  useArchiveItem,
  useDeleteItem,
  useFlagClaim,
  useResolveDispute,
  useSetMemberRole,
  useSuspendMember,
} from "@/lib/queries";
import type { Claim, User } from "@/lib/types";
import { cn, fullDate, relativeTime, shortDate } from "@/lib/utils";

type Tab = "overview" | "disputes" | "items" | "claims" | "members" | "audit";

export default function AdminPage({ user }: { user: User }) {
  const [tab, setTab] = useState<Tab>("overview");
  const { data: stats } = useAdminStats();
  const { data: disputes } = useAdminDisputes();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-ink">
          <ShieldCheck className="size-7 text-primary" aria-hidden="true" />
          Administration
        </h1>
        <p className="mt-1 text-muted">
          {user.organizationName} — moderation, adjudication and the operational picture.
        </p>
      </header>

      <div className="overflow-x-auto pb-1">
        <Segmented<Tab>
          label="Administration section"
          value={tab}
          onChange={setTab}
          options={[
            { value: "overview", label: "Overview" },
            { value: "disputes", label: "Disputes", count: disputes?.length || undefined },
            { value: "items", label: "Items" },
            { value: "claims", label: "Claims" },
            { value: "members", label: "Members" },
            { value: "audit", label: "Audit log" },
          ]}
        />
      </div>

      {tab === "overview" && <OverviewTab stats={stats} />}
      {tab === "disputes" && <DisputesTab disputes={disputes} />}
      {tab === "items" && <ItemsTab />}
      {tab === "claims" && <ClaimsTab />}
      {tab === "members" && <MembersTab currentUser={user} />}
      {tab === "audit" && <AuditTab />}
    </div>
  );
}

/* ========================================================================== */
/* Overview                                                                    */
/* ========================================================================== */

function OverviewTab({ stats }: { stats: ReturnType<typeof useAdminStats>["data"] }) {
  const { data: analytics, isPending, isError, refetch } = useAdminAnalytics();

  if (isError) {
    return <ErrorPanel message="Could not load the dashboard." onRetry={() => void refetch()} />;
  }

  const tiles = [
    { label: "Open items", value: stats?.activeItems ?? 0, icon: Package, tone: "text-primary" },
    { label: "Returned", value: stats?.returnedItems ?? 0, icon: CheckCircle2, tone: "text-success" },
    { label: "Claims to review", value: stats?.pendingClaims ?? 0, icon: Clock, tone: "text-warning" },
    { label: "Disputes", value: stats?.disputedClaims ?? 0, icon: Scale, tone: "text-danger" },
    { label: "Unclaimed", value: stats?.unclaimedItems ?? 0, icon: AlertTriangle, tone: "text-warning" },
    { label: "Members", value: stats?.totalUsers ?? 0, icon: Users, tone: "text-primary" },
  ];

  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {tiles.map(({ label, value, icon: Icon, tone }) => (
          <li key={label}>
            <Card className="p-5">
              <Icon className={cn("mb-3 size-6", tone)} aria-hidden="true" />
              <p className="font-display text-3xl font-bold tabular-nums text-ink">{value}</p>
              <p className="mt-0.5 text-sm font-semibold text-muted">{label}</p>
            </Card>
          </li>
        ))}
      </ul>

      {/* The two numbers that say whether the service works at all. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-muted">
            <TrendingUp className="size-4 text-success" aria-hidden="true" />
            Return rate
          </div>
          <p className="mt-2 font-display text-4xl font-bold text-ink">
            {stats?.returnRate?.toFixed(0) ?? 0}%
          </p>
          <p className="mt-1 text-sm text-muted">
            of handed-in items reach their owner. A physical desk typically manages around 30%.
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-muted">
            <Clock className="size-4 text-primary" aria-hidden="true" />
            Median time to return
          </div>
          <p className="mt-2 font-display text-4xl font-bold text-ink">
            {stats?.medianHoursToReturn == null
              ? "—"
              : stats.medianHoursToReturn < 48
                ? `${stats.medianHoursToReturn.toFixed(0)}h`
                : `${(stats.medianHoursToReturn / 24).toFixed(1)}d`}
          </p>
          <p className="mt-1 text-sm text-muted">
            Median rather than mean, so one forgotten umbrella does not skew it.
          </p>
        </Card>
      </div>

      {isPending ? (
        <SkeletonRows count={2} />
      ) : (
        analytics && (
          <>
            {analytics.insights.length > 0 && (
              <Card className="p-6">
                <CardTitle className="mb-4 flex items-center gap-2 text-lg">
                  <Lightbulb className="size-5 text-warning" aria-hidden="true" />
                  What the data says
                </CardTitle>
                <ul className="space-y-3">
                  {analytics.insights.map((insight) => (
                    <li key={insight} className="flex gap-3 text-sm leading-relaxed text-ink">
                      <span
                        aria-hidden="true"
                        className="mt-2 size-1.5 shrink-0 rounded-pill bg-primary"
                      />
                      <span className="text-balance-pretty">{insight}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              <ChartCard
                title="Where things go missing"
                description="Reports by building — the case for a drop box."
              >
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                    data={analytics.lossesByBuilding.slice(0, 8)}
                    layout="vertical"
                    margin={{ left: 8, right: 16 }}
                  >
                    <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                    <XAxis type="number" tick={{ fontSize: 12 }} stroke="hsl(var(--fg-muted))" />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={110}
                      tick={{ fontSize: 12 }}
                      stroke="hsl(var(--fg-muted))"
                    />
                    <Tooltip content={<ClayTooltip />} cursor={{ fill: "hsl(var(--primary) / 0.08)" }} />
                    <Bar dataKey="count" name="Reports" radius={[0, 8, 8, 0]} fill="hsl(var(--primary))" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="What goes missing" description="Reports by category.">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={analytics.itemsByCategory.slice(0, 8)} margin={{ left: -12 }}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11 }}
                      stroke="hsl(var(--fg-muted))"
                      angle={-25}
                      textAnchor="end"
                      height={70}
                    />
                    <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--fg-muted))" allowDecimals={false} />
                    <Tooltip content={<ClayTooltip />} cursor={{ fill: "hsl(var(--primary) / 0.08)" }} />
                    <Bar dataKey="count" name="Reports" radius={[8, 8, 0, 0]}>
                      {analytics.itemsByCategory.slice(0, 8).map((_, index) => (
                        <Cell
                          key={index}
                          fill={index === 0 ? "hsl(var(--primary))" : "hsl(var(--primary) / 0.55)"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            <ChartCard title="Activity over the last 30 days" description="Daily reports and returns.">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={analytics.reportsOverTime} margin={{ left: -16, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--fg-muted))"
                    tickFormatter={(value: string) => value.slice(5)}
                    minTickGap={24}
                  />
                  <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--fg-muted))" allowDecimals={false} />
                  <Tooltip content={<ClayTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Line
                    type="monotone"
                    dataKey="lost"
                    name="Lost"
                    stroke="hsl(var(--danger))"
                    strokeWidth={2.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="found"
                    name="Found"
                    stroke="hsl(var(--success))"
                    strokeWidth={2.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="returned"
                    name="Returned"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2.5}
                    strokeDasharray="5 4"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </>
        )
      )}
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-lg">
          <BarChart3 className="size-5 text-primary" aria-hidden="true" />
          {title}
        </CardTitle>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </CardHeader>
      <CardBody>{children}</CardBody>
    </Card>
  );
}

/** Recharts' default tooltip ignores the theme; this one uses the clay surfaces. */
function ClayTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string }[];
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="clay-sm border border-line/60 p-3 text-sm">
      <p className="mb-1 font-bold text-ink">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="flex items-center gap-2 text-muted">
          <span
            aria-hidden="true"
            className="size-2 rounded-pill"
            style={{ backgroundColor: entry.color }}
          />
          {entry.name}: <span className="font-bold text-ink">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

/* ========================================================================== */
/* Disputes                                                                    */
/* ========================================================================== */

function DisputesTab({ disputes }: { disputes: Claim[] | undefined }) {
  const resolve = useResolveDispute();
  const toast = useToast();
  const [active, setActive] = useState<Claim | null>(null);
  const [decision, setDecision] = useState<"uphold" | "reject">("uphold");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!disputes) return <SkeletonRows count={2} />;

  if (disputes.length === 0) {
    return (
      <Card className="p-10 text-center">
        <CheckCircle2 className="mx-auto mb-4 size-12 text-success" aria-hidden="true" />
        <h2 className="font-display text-xl font-bold text-ink">Nothing to adjudicate</h2>
        <p className="mt-1 text-muted">
          No claims are currently referred for review.
        </p>
      </Card>
    );
  }

  async function submit() {
    if (!active) return;
    setError(null);
    try {
      await resolve.mutateAsync({ id: active.id, decision, note: note.trim() });
      toast.success(
        decision === "uphold" ? "Claim upheld" : "Claim declined",
        "Both parties have been notified.",
      );
      setActive(null);
      setNote("");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That did not work.");
    }
  }

  return (
    <>
      <Alert tone="warning" title="These claims are frozen">
        No handover code can be issued or used on a disputed claim until you decide.
      </Alert>

      <ul className="mt-5 space-y-4">
        {disputes.map((claim) => (
          <li key={claim.id}>
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-ink">{claim.itemTitle}</h3>
                  <p className="text-sm text-muted">
                    Referred <time dateTime={claim.createdAt}>{relativeTime(claim.createdAt)}</time>
                  </p>
                </div>
                <ClaimStatusBadge status={claim.status} />
              </div>

              {claim.disputeReason && (
                <div className="mb-4 rounded-clay-sm bg-danger-soft p-3">
                  <p className="mb-1 text-xs font-bold uppercase tracking-wide text-danger-strong">
                    Reason given
                  </p>
                  <p className="text-sm text-ink">{claim.disputeReason}</p>
                </div>
              )}

              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <Party
                  role="Claimant"
                  name={claim.claimerName}
                  initials={claim.claimerInitials}
                  email={claim.claimerEmail}
                  trust={claim.claimerTrustScore}
                  statement={claim.message}
                />
                <Party
                  role="Reporter"
                  name={claim.reporterName}
                  initials={claim.reporterInitials}
                  email={claim.reporterEmail}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/claim/${claim.id}`}>Read the full conversation</Link>
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setActive(claim);
                    setDecision("uphold");
                    setNote("");
                  }}
                >
                  <Scale aria-hidden="true" />
                  Decide
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(active)} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decide this claim</DialogTitle>
            <DialogDescription>
              Upholding records the item as returned to the claimant. Declining releases it back to
              the feed. Your note is sent to both parties and kept on the permanent record.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {error && <Alert tone="danger">{error}</Alert>}

            <div className="space-y-2">
              <label htmlFor="decision-select" className="block text-sm font-bold text-ink">
                Decision
              </label>
              <Select
                id="decision-select"
                value={decision}
                onChange={(event) => setDecision(event.target.value as "uphold" | "reject")}
              >
                <option value="uphold">Uphold — the claimant is the rightful owner</option>
                <option value="reject">Decline — the claim is not supported</option>
              </Select>
            </div>

            <Field label="Reasoning" required hint="Both parties will read this.">
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={4}
                maxLength={1000}
                placeholder="The claimant described the serial number and contents, which match the reporter's private notes."
              />
            </Field>
            <CharacterCount value={note} min={10} max={1000} />
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setActive(null)}>
              Cancel
            </Button>
            <Button
              variant={decision === "uphold" ? "success" : "danger"}
              loading={resolve.isPending}
              disabled={note.trim().length < 10}
              onClick={submit}
            >
              {decision === "uphold" ? "Uphold claim" : "Decline claim"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Party({
  role,
  name,
  initials,
  email,
  trust,
  statement,
}: {
  role: string;
  name: string;
  initials: string;
  email: string | null;
  trust?: number;
  statement?: string;
}) {
  return (
    <div className="rounded-clay-sm bg-sunken/70 p-3">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-subtle">{role}</p>
      <div className="flex items-center gap-2.5">
        <Avatar name={name} initials={initials} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-ink">{name}</p>
          {email && <p className="truncate text-xs text-muted">{email}</p>}
        </div>
      </div>
      {trust !== undefined && (
        <p className="mt-2 text-xs text-muted">{trust} trust points</p>
      )}
      {statement && (
        <p className="mt-2 line-clamp-4 border-l-2 border-line pl-2 text-xs italic text-muted">
          “{statement}”
        </p>
      )}
    </div>
  );
}

/* ========================================================================== */
/* Items                                                                       */
/* ========================================================================== */

function ItemsTab() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const { data, isPending } = useAdminItems(page, query);
  const deleteItem = useDeleteItem();
  const archiveItem = useArchiveItem();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; title: string } | null>(null);
  const [archiving, setArchiving] = useState<{ id: number; title: string } | null>(null);
  const [disposition, setDisposition] = useState("Donated");

  return (
    <div className="space-y-4">
      <input
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPage(1);
        }}
        placeholder="Search all items…"
        aria-label="Search all items"
        className="clay-well h-11 w-full max-w-md border-2 border-transparent px-4 text-ink placeholder:text-subtle focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
      />

      {isPending ? (
        <SkeletonRows count={5} />
      ) : (
        <>
          <ul className="space-y-3">
            {data?.items.map((item) => (
              <li key={item.id}>
                <Card elevation="sm" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <Link
                    href={`/item/${item.id}`}
                    className="min-w-0 flex-1 rounded-clay-sm focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
                  >
                    <span className="mb-1 flex flex-wrap items-center gap-2">
                      <ItemTypeBadge type={item.type} size="sm" />
                      <ItemStatusBadge status={item.status} size="sm" />
                    </span>
                    <span className="block truncate font-bold text-ink">{item.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {item.reporterEmail ?? item.reporterName} ·{" "}
                      <time dateTime={item.createdAt}>{shortDate(item.createdAt)}</time>
                    </span>
                  </Link>

                  <div className="flex shrink-0 gap-2">
                    {item.status === "unclaimed" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setArchiving({ id: item.id, title: item.title })}
                      >
                        <Archive aria-hidden="true" />
                        Dispose
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${item.title}`}
                      className="text-danger-strong"
                      onClick={() => setConfirmDelete({ id: item.id, title: item.title })}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>

          <Pager page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title="Delete this item?"
        description={`"${confirmDelete?.title}" and all its claims will be permanently removed. The audit record of the deletion is kept.`}
        confirmLabel="Delete permanently"
        destructive
        loading={deleteItem.isPending}
        onConfirm={async () => {
          if (!confirmDelete) return;
          try {
            await deleteItem.mutateAsync(confirmDelete.id);
            toast.success("Item deleted");
          } catch (error) {
            toast.error("Could not delete", error instanceof ApiError ? error.message : undefined);
          }
          setConfirmDelete(null);
        }}
      />

      <Dialog open={Boolean(archiving)} onOpenChange={(open) => !open && setArchiving(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record a disposal</DialogTitle>
            <DialogDescription>
              “{archiving?.title}” passed its retention window. Recording what happened to it closes
              the item and leaves a dated entry in the audit log.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <label htmlFor="disposition-select" className="block text-sm font-bold text-ink">
              What happened to it?
            </label>
            <Select
              id="disposition-select"
              value={disposition}
              onChange={(event) => setDisposition(event.target.value)}
            >
              <option>Donated</option>
              <option>Disposed of</option>
              <option>Returned to finder</option>
              <option>Transferred to security</option>
              <option>Still held at the desk</option>
            </Select>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setArchiving(null)}>
              Cancel
            </Button>
            <Button
              loading={archiveItem.isPending}
              onClick={async () => {
                if (!archiving) return;
                try {
                  await archiveItem.mutateAsync({ id: archiving.id, disposition });
                  toast.success("Disposal recorded");
                  setArchiving(null);
                } catch (error) {
                  toast.error("Could not record disposal", error instanceof ApiError ? error.message : undefined);
                }
              }}
            >
              Record disposal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ========================================================================== */
/* Claims                                                                      */
/* ========================================================================== */

function ClaimsTab() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const { data, isPending } = useAdminClaims(page, status);
  const flag = useFlagClaim();
  const toast = useToast();

  return (
    <div className="space-y-4">
      <div className="max-w-xs space-y-2">
        <label htmlFor="claim-status-filter" className="block text-sm font-bold text-ink">
          Filter by status
        </label>
        <Select
          id="claim-status-filter"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All claims</option>
          <option value="pending">Awaiting review</option>
          <option value="accepted">Accepted</option>
          <option value="awaiting_handover">Handover in progress</option>
          <option value="verified">Returned</option>
          <option value="rejected">Declined</option>
          <option value="disputed">Under review</option>
        </Select>
      </div>

      {isPending ? (
        <SkeletonRows count={5} />
      ) : (
        <>
          <ul className="space-y-3">
            {data?.items.map((claim) => (
              <li key={claim.id}>
                <Card
                  elevation="sm"
                  className={cn("flex flex-col gap-3 p-4 sm:flex-row sm:items-center", claim.flagged && "border-l-4 border-l-danger")}
                >
                  <Link
                    href={`/claim/${claim.id}`}
                    className="min-w-0 flex-1 rounded-clay-sm focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
                  >
                    <span className="mb-1 flex flex-wrap items-center gap-2">
                      <ClaimStatusBadge status={claim.status} size="sm" />
                      {claim.flagged && (
                        <span className="rounded-pill bg-danger-soft px-2.5 py-1 text-[0.6875rem] font-bold text-danger-strong">
                          Flagged
                        </span>
                      )}
                    </span>
                    <span className="block truncate font-bold text-ink">{claim.itemTitle}</span>
                    <span className="block truncate text-xs text-muted">
                      {claim.claimerName} → {claim.reporterName} ·{" "}
                      <time dateTime={claim.createdAt}>{shortDate(claim.createdAt)}</time>
                    </span>
                  </Link>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    onClick={async () => {
                      try {
                        await flag.mutateAsync({ id: claim.id, flagged: !claim.flagged });
                        toast.success(claim.flagged ? "Flag removed" : "Claim flagged for review");
                      } catch (error) {
                        toast.error("Could not update the flag", error instanceof ApiError ? error.message : undefined);
                      }
                    }}
                  >
                    <Flag aria-hidden="true" />
                    {claim.flagged ? "Unflag" : "Flag"}
                  </Button>
                </Card>
              </li>
            ))}
          </ul>

          <Pager page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
        </>
      )}
    </div>
  );
}

/* ========================================================================== */
/* Members                                                                     */
/* ========================================================================== */

function MembersTab({ currentUser }: { currentUser: User }) {
  const [page, setPage] = useState(1);
  const { data, isPending } = useAdminMembers(page);
  const setRole = useSetMemberRole();
  const suspend = useSuspendMember();
  const toast = useToast();

  return (
    <div className="space-y-4">
      <Alert tone="info">
        Elevated roles are granted here and nowhere else. Sign-up cannot request them.
      </Alert>

      {isPending ? (
        <SkeletonRows count={5} />
      ) : (
        <>
          <ul className="space-y-3">
            {data?.items.map((member) => {
              const isSelf = member.id === currentUser.id;
              return (
                <li key={member.id}>
                  <Card elevation="sm" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <Avatar name={member.name} initials={member.initials} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-ink">
                        {member.name}
                        {isSelf && (
                          <span className="ml-2 rounded-pill bg-primary px-2 py-0.5 text-[0.625rem] font-bold text-primary-fg">
                            You
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {member.email} · {member.trustScore} points
                        {member.department ? ` · ${member.department}` : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <label htmlFor={`role-${member.id}`} className="sr-only">
                        Role for {member.name}
                      </label>
                      <Select
                        id={`role-${member.id}`}
                        value={member.role}
                        disabled={isSelf}
                        className="h-10 w-36"
                        onChange={async (event) => {
                          const role = event.target.value;
                          try {
                            await setRole.mutateAsync({ id: member.id, role });
                            toast.success(`${member.name} is now ${role}`);
                          } catch (error) {
                            toast.error("Could not change role", error instanceof ApiError ? error.message : undefined);
                          }
                        }}
                      >
                        <option value="student">Student</option>
                        <option value="faculty">Faculty</option>
                        <option value="staff">Desk staff</option>
                        <option value="admin">Administrator</option>
                      </Select>

                      {!isSelf && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            try {
                              await suspend.mutateAsync({ id: member.id, suspended: true });
                              toast.success(`${member.name} suspended`);
                            } catch (error) {
                              toast.error("Could not suspend member", error instanceof ApiError ? error.message : undefined);
                            }
                          }}
                        >
                          Suspend
                        </Button>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>

          <Pager page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
        </>
      )}
    </div>
  );
}

/* ========================================================================== */
/* Audit                                                                       */
/* ========================================================================== */

function AuditTab() {
  const [page, setPage] = useState(1);
  const { data, isPending } = useAdminAudit(page);

  return (
    <div className="space-y-4">
      <Alert tone="info" title="Append-only">
        Nothing in the application edits or deletes these entries. This is the record a dispute is
        settled from.
      </Alert>

      {isPending ? (
        <SkeletonRows count={6} />
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <caption className="sr-only">
                  Audit log of every recorded action, newest first
                </caption>
                <thead className="border-b border-line/60 bg-sunken/70 text-xs uppercase tracking-wide text-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-bold">
                      When
                    </th>
                    <th scope="col" className="px-4 py-3 font-bold">
                      Action
                    </th>
                    <th scope="col" className="px-4 py-3 font-bold">
                      Who
                    </th>
                    <th scope="col" className="px-4 py-3 font-bold">
                      Detail
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/50">
                  {data?.items.map((event) => (
                    <tr key={event.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                        <time dateTime={event.createdAt}>{fullDate(event.createdAt)}</time>
                      </td>
                      <td className="px-4 py-3">
                        <code className="rounded-clay-sm bg-sunken px-2 py-1 font-mono text-xs text-ink">
                          {event.action}
                        </code>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted">
                        {event.actorEmail ?? "system"}
                        {event.ipAddress && (
                          <span className="block text-subtle">{event.ipAddress}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted">{event.detail ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Pager page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
        </>
      )}
    </div>
  );
}

function Pager({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-3 pt-2">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </Button>
      <span className="text-sm font-bold text-muted">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="secondary"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}
