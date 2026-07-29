import { ArrowRight, Bell, Inbox, PackageSearch } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { ItemRow } from "@/components/app/item-card";
import { Avatar } from "@/components/clay/avatar";
import { ClaimStatusBadge } from "@/components/clay/badge";
import { Button } from "@/components/clay/button";
import { Card } from "@/components/clay/card";
import { EmptyState, ErrorPanel, SkeletonRows } from "@/components/clay/feedback";
import { ClayBackpack, ClayBooks, ClayIdCard } from "@/components/clay/clay-3d";
import { Segmented } from "@/components/clay/segmented";
import { useActivity } from "@/lib/queries";
import type { Claim } from "@/lib/types";
import { relativeTime } from "@/lib/utils";

type Tab = "inbox" | "mine" | "reports";

/**
 * My Activity.
 *
 * Claims are split by direction. The previous version merged claims a user made
 * with claims made against their items into one "My Claims" list, which is how
 * the accept button — the action the entire flow depends on — ended up with
 * nowhere to live. "Needs you" is now the default tab and carries a count,
 * because it is the only tab with a pending decision in it.
 */
export default function ActivityPage() {
  const { data, isPending, isError, refetch } = useActivity();
  const [tab, setTab] = useState<Tab>("inbox");

  if (isError) {
    return <ErrorPanel message="We could not load your activity." onRetry={() => void refetch()} />;
  }

  const incoming = data?.claimsOnMyItems ?? [];
  const outgoing = data?.claimsIMade ?? [];
  const reports = data?.reportedItems ?? [];

  const needsAction = incoming.filter((claim) => claim.canAccept).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold text-ink">My activity</h1>
        <p className="mt-1 text-muted">Everything you have reported, claimed, or been asked about.</p>
      </header>

      <Segmented<Tab>
        label="Activity section"
        value={tab}
        onChange={setTab}
        className="w-full sm:w-auto"
        options={[
          { value: "inbox", label: "Needs you", count: needsAction || undefined },
          { value: "mine", label: "My claims", count: outgoing.length || undefined },
          { value: "reports", label: "My reports", count: reports.length || undefined },
        ]}
      />

      {isPending ? (
        <SkeletonRows count={3} />
      ) : tab === "inbox" ? (
        incoming.length === 0 ? (
          <EmptyState
            art={<ClayIdCard tone="sky" />}
            title="Nothing waiting on you"
            description="When somebody claims one of your reports, it lands here for you to review."
          />
        ) : (
          <ul className="space-y-3">
            {incoming.map((claim) => (
              <li key={claim.id}>
                <ClaimRow claim={claim} perspective="incoming" />
              </li>
            ))}
          </ul>
        )
      ) : tab === "mine" ? (
        outgoing.length === 0 ? (
          <EmptyState
            art={<ClayBackpack tone="violet" />}
            title="You have not claimed anything"
            description="Spot something of yours on the feed and tell the reporter what only you would know."
            action={
              <Button asChild>
                <Link href="/feed">Browse items</Link>
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3">
            {outgoing.map((claim) => (
              <li key={claim.id}>
                <ClaimRow claim={claim} perspective="outgoing" />
              </li>
            ))}
          </ul>
        )
      ) : reports.length === 0 ? (
        <EmptyState
          art={<ClayBooks />}
          title="No reports yet"
          description="Report something you have lost, or hand in something you found."
          action={
            <Button asChild>
              <Link href="/report">Report an item</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {reports.map((item) => (
            <li key={item.id}>
              <ItemRow item={item} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ClaimRow({
  claim,
  perspective,
}: {
  claim: Claim;
  perspective: "incoming" | "outgoing";
}) {
  const counterpartName = perspective === "incoming" ? claim.claimerName : claim.reporterName;
  const counterpartInitials =
    perspective === "incoming" ? claim.claimerInitials : claim.reporterInitials;

  return (
    <Card elevation="sm" className="p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={counterpartName} initials={counterpartInitials} />

        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <ClaimStatusBadge status={claim.status} size="sm" />
            {claim.canAccept && (
              <span className="rounded-pill bg-warning-soft px-2.5 py-1 text-[0.6875rem] font-bold text-warning-strong">
                Waiting on you
              </span>
            )}
          </div>

          <p className="truncate font-bold text-ink">{claim.itemTitle}</p>
          <p className="truncate text-sm text-muted">
            {perspective === "incoming" ? `${counterpartName} claims this` : `Reported by ${counterpartName}`}
            {" · "}
            <time dateTime={claim.createdAt}>{relativeTime(claim.createdAt)}</time>
          </p>
          <p className="mt-2 line-clamp-2 border-l-2 border-line pl-3 text-sm italic text-muted">
            “{claim.message}”
          </p>
        </div>

        <Button asChild variant={claim.canAccept ? "primary" : "secondary"} className="shrink-0">
          <Link href={`/claim/${claim.id}`}>
            {claim.canAccept ? "Review" : "Open"}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}
