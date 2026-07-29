import {
  ArrowLeft,
  CalendarClock,
  HandCoins,
  MapPin,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  User as UserIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { CategoryPlaceholder } from "@/components/app/item-card";
import { PersonChip } from "@/components/clay/avatar";
import { ItemStatusBadge, ItemTypeBadge } from "@/components/clay/badge";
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
import { Alert, ErrorPanel, LoadingPanel } from "@/components/clay/feedback";
import { CharacterCount, Field, Textarea } from "@/components/clay/field";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { useCreateClaim, useDeleteItem, useItem, useItemMatches } from "@/lib/queries";
import type { User } from "@/lib/types";
import { fullDate, relativeTime } from "@/lib/utils";

const CLAIM_MIN = 20;
const CLAIM_MAX = 1000;

export default function ItemDetailPage({ user }: { user: User }) {
  const [, params] = useRoute("/item/:id");
  const [, navigate] = useLocation();
  const toast = useToast();
  const itemId = Number(params?.id);

  const { data: item, isPending, isError, refetch } = useItem(itemId);
  const { data: matches } = useItemMatches(itemId, Boolean(item));
  const createClaim = useCreateClaim();
  const deleteItem = useDeleteItem();

  const [claimOpen, setClaimOpen] = useState(false);
  const [claimMessage, setClaimMessage] = useState("");
  const [claimError, setClaimError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (isPending) return <LoadingPanel label="Loading item" />;
  if (isError || !item) {
    return (
      <ErrorPanel
        title="Item not found"
        message="This report may have been removed, or it belongs to a different campus."
        onRetry={() => void refetch()}
      />
    );
  }

  const isReporter = item.reportedBy === user.id;
  const canClaim = !isReporter && (item.status === "active" || item.status === "aging" || item.status === "unclaimed");
  const canDelete = isReporter || user.isAdmin;

  async function submitClaim(event: FormEvent) {
    event.preventDefault();
    setClaimError(null);

    try {
      const claim = await createClaim.mutateAsync({
        itemId,
        message: claimMessage.trim(),
      });
      setClaimOpen(false);
      setClaimMessage("");
      toast.success(
        "Claim sent",
        `${item?.reporterName} will review your description and decide.`,
      );
      navigate(`/claim/${claim.id}`);
    } catch (error) {
      setClaimError(error instanceof ApiError ? error.message : "That did not work. Try again.");
    }
  }

  async function handleDelete() {
    try {
      await deleteItem.mutateAsync(itemId);
      toast.success("Report removed");
      navigate("/feed");
    } catch (error) {
      toast.error(
        "Could not remove it",
        error instanceof ApiError ? error.message : undefined,
      );
    }
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/feed">
          <ArrowLeft aria-hidden="true" />
          Back to explore
        </Link>
      </Button>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* -------------------------------------------------------------- */}
        {/* Item                                                            */}
        {/* -------------------------------------------------------------- */}
        <Card elevation="lg" className="overflow-hidden">
          <div className="relative aspect-[16/10] bg-sunken">
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={`Photo of ${item.title}`}
                className="size-full object-cover"
              />
            ) : (
              <div className="grid size-full place-items-center gap-3">
                <CategoryPlaceholder category={item.category} className="h-auto bg-transparent" />
                <p className="text-sm text-subtle">No photo was provided for this report</p>
              </div>
            )}

            <div className="absolute inset-x-4 top-4 flex flex-wrap gap-2">
              <ItemTypeBadge type={item.type} />
              <ItemStatusBadge status={item.status} />
              {/* Fixed black for the same reason as the tag badge: an ink-tinted
                  overlay inverts in dark mode and loses its contrast. */}
              {item.loggedAtDesk && (
                <span className="rounded-pill bg-black/85 px-3 py-1.5 text-xs font-bold text-white">
                  Logged at the desk
                </span>
              )}
            </div>
          </div>

          <div className="space-y-6 p-6">
            <div>
              <h1 className="font-display text-3xl font-bold leading-tight text-ink">
                {item.title}
              </h1>
              {item.tagCode && (
                <p className="mt-2 text-sm text-muted">
                  Desk tag{" "}
                  <span className="rounded-clay-sm bg-sunken px-2 py-1 font-mono font-bold tracking-wider text-ink">
                    {item.tagCode}
                  </span>
                </p>
              )}
            </div>

            <p className="whitespace-pre-wrap text-balance-pretty leading-relaxed text-ink/90">
              {item.description}
            </p>

            <dl className="grid gap-4 rounded-clay bg-sunken/70 p-5 sm:grid-cols-2">
              <Detail icon={MapPin} label="Where">
                {item.zoneLabel ? (
                  <>
                    {item.zoneLabel}
                    <span className="block text-xs text-muted">{item.location}</span>
                  </>
                ) : (
                  item.location
                )}
              </Detail>

              <Detail icon={Tag} label="Category">
                {item.category}
              </Detail>

              <Detail icon={CalendarClock} label={item.type === "lost" ? "Lost" : "Found"}>
                {item.occurredAt ? fullDate(item.occurredAt) : "Not specified"}
              </Detail>

              <Detail icon={UserIcon} label="Reported">
                <time dateTime={item.createdAt}>{relativeTime(item.createdAt)}</time>
              </Detail>
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line/60 pt-5">
              <PersonChip
                name={item.reporterName}
                initials={item.reporterInitials}
                meta={
                  item.reporterTrustScore > 0
                    ? `${item.reporterTrustScore} trust points`
                    : "Reported this item"
                }
              />
              {item.reporterTrustScore >= 25 && (
                <span className="flex items-center gap-1.5 rounded-pill bg-success-soft px-3 py-1.5 text-xs font-bold text-success-strong">
                  <Trophy className="size-3.5" aria-hidden="true" />
                  Trusted member
                </span>
              )}
            </div>
          </div>
        </Card>

        {/* -------------------------------------------------------------- */}
        {/* Actions                                                         */}
        {/* -------------------------------------------------------------- */}
        <div className="space-y-5">
          {canClaim && (
            <Card className="p-6">
              <h2 className="mb-2 font-display text-xl font-bold text-ink">
                {item.type === "found" ? "Is this yours?" : "Did you find this?"}
              </h2>
              <p className="mb-5 text-balance-pretty text-sm leading-relaxed text-muted">
                {item.type === "found"
                  ? `Tell ${item.reporterName} something only the owner would know. They review it before anything is handed over.`
                  : `Let ${item.reporterName} know you have it. They will confirm the details with you before you meet.`}
              </p>
              <Button size="lg" block onClick={() => setClaimOpen(true)}>
                <HandCoins aria-hidden="true" />
                {item.type === "found" ? "This is mine" : "I found this"}
              </Button>
            </Card>
          )}

          {isReporter && item.status === "active" && (
            <Alert tone="info" title="This is your report">
              {item.claimCount > 0
                ? `${item.claimCount} ${item.claimCount === 1 ? "person has" : "people have"} claimed this. Review them under Activity.`
                : "Nobody has claimed it yet. We will tell you the moment somebody does."}
            </Alert>
          )}

          {item.status === "claimed" && (
            <Alert tone="warning" title="Handover in progress">
              Someone is already collecting this item.
            </Alert>
          )}

          {item.status === "returned" && (
            <Alert tone="success" title="Back with its owner">
              This handover was completed and verified
              {item.resolvedAt ? ` ${relativeTime(item.resolvedAt)}` : ""}.
            </Alert>
          )}

          {/* Suggested pairings for this specific item. */}
          {matches && matches.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader className="flex items-center gap-2 pb-3">
                <Sparkles className="size-5 text-primary" aria-hidden="true" />
                <CardTitle className="text-lg">Possible matches</CardTitle>
              </CardHeader>
              <CardBody className="space-y-3">
                {matches.slice(0, 3).map((match) => (
                  <Link
                    key={match.id}
                    href={`/item/${match.otherItem.id}`}
                    className="flex items-center gap-3 rounded-clay-sm bg-sunken/70 p-3 transition-colors hover:bg-sunken focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
                  >
                    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-clay-sm bg-surface">
                      {match.otherItem.imageUrl ? (
                        <img src={match.otherItem.imageUrl} alt="" className="size-full object-cover" />
                      ) : (
                        <CategoryPlaceholder
                          category={match.otherItem.category}
                          className="bg-transparent"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-ink">
                        {match.otherItem.title}
                      </span>
                      <span className="text-xs capitalize text-primary-strong">
                        {match.confidence} · {match.score}% confidence
                      </span>
                    </span>
                  </Link>
                ))}
                <Button asChild variant="ghost" size="sm" block>
                  <Link href="/matches">See all matches</Link>
                </Button>
              </CardBody>
            </Card>
          )}

          {canDelete && (
            <Button variant="ghost" block onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden="true" />
              {user.isAdmin && !isReporter ? "Remove as administrator" : "Remove this report"}
            </Button>
          )}
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Claim dialog                                                      */}
      {/* ---------------------------------------------------------------- */}
      <Dialog open={claimOpen} onOpenChange={setClaimOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {item.type === "found" ? "Prove it is yours" : "Describe what you found"}
            </DialogTitle>
            <DialogDescription>
              {item.type === "found"
                ? "Describe something not visible in the photo or the description — what is inside, a scratch, a lock screen, a sticker. Vague claims get declined."
                : "Confirm details that match the owner's description, so they know you have the right item."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submitClaim} className="space-y-4">
            {claimError && <Alert tone="danger">{claimError}</Alert>}

            <Field label="Your description" labelHidden required>
              <Textarea
                autoFocus
                value={claimMessage}
                onChange={(event) => setClaimMessage(event.target.value)}
                placeholder="There is a blue notebook inside with mechanical drawings, and the zip pull on the front pocket is broken…"
                rows={6}
                maxLength={CLAIM_MAX}
                required
              />
            </Field>
            <CharacterCount value={claimMessage} min={CLAIM_MIN} max={CLAIM_MAX} />

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setClaimOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={createClaim.isPending}
                loadingLabel="Sending your claim"
                disabled={claimMessage.trim().length < CLAIM_MIN}
              >
                Send claim
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Remove this report?"
        description={
          item.claimCount > 0
            ? `This report has ${item.claimCount} claim${item.claimCount === 1 ? "" : "s"} against it. Removing it closes them all and cannot be undone.`
            : "This cannot be undone. The report disappears from the feed immediately."
        }
        confirmLabel="Remove report"
        destructive
        loading={deleteItem.isPending}
        onConfirm={handleDelete}
      />
    </div>
  );
}

/**
 * One term/definition pair.
 *
 * The icon sits inside the {@code <dt>} rather than beside it: a {@code <div>}
 * within a {@code <dl>} may contain only {@code <dt>} and {@code <dd>}, and a
 * third sibling breaks the pairing a screen reader announces.
 */
function Detail({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-subtle">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 pl-6 text-sm font-semibold text-ink">{children}</dd>
    </div>
  );
}
