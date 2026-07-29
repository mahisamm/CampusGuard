import { MapPin, MessagesSquare, Tag } from "lucide-react";
import { Link } from "wouter";
import { ItemStatusBadge, ItemTypeBadge } from "@/components/clay/badge";
import { Card } from "@/components/clay/card";
import { CLAY_BY_CATEGORY, ClayBackpack, type ClayTone } from "@/components/clay/clay-3d";
import { useTilt } from "@/lib/motion";
import type { Item } from "@/lib/types";
import { cn, pluralise, relativeTime } from "@/lib/utils";

/**
 * Stand-in artwork for a report with no photograph.
 *
 * A generic broken-image glyph reads as a failure — as though the picture were
 * meant to be there and did not load. A modelled object of the right kind reads
 * as a deliberate placeholder, still says what sort of thing it is, and keeps a
 * feed of mostly-photoless reports from looking like a wall of grey rectangles.
 *
 * Tone is derived from the category rather than chosen at random, so the same
 * category always looks the same on every screen it appears on.
 */
const CATEGORY_TONE: Record<string, ClayTone> = {
  Electronics: "sky",
  Bags: "violet",
  Clothing: "coral",
  Books: "honey",
  Keys: "honey",
  "ID Cards": "sky",
  Wallets: "sand",
  Documents: "sand",
  Jewellery: "violet",
  Accessories: "mint",
  "Sports Equipment": "mint",
};

export function CategoryPlaceholder({ category, className }: { category: string; className?: string }) {
  const Art = CLAY_BY_CATEGORY[category] ?? ClayBackpack;
  return (
    <div className={cn("grid size-full place-items-center bg-sunken p-[12%]", className)}>
      <Art tone={CATEGORY_TONE[category] ?? "sand"} />
      <span className="sr-only">No photo provided</span>
    </div>
  );
}

/**
 * Feed card.
 *
 * The whole card is one link rather than a card containing several links: a
 * card that holds a nested "claim" button produces two overlapping targets and
 * an ambiguous tab order. The claim action lives on the detail page, one tap
 * away, where there is room to explain what a claim requires.
 */
export function ItemCard({ item, priority = false }: { item: Item; priority?: boolean }) {
  const resolved = item.status === "returned" || item.status === "archived";
  // Shallow on purpose. A feed is a scanning surface, and a card that turns far
  // enough to be noticed individually makes the grid harder to read as a grid.
  const tilt = useTilt<HTMLDivElement>(4);

  return (
    // h-full so every card in a grid row is the same height regardless of how
    // many lines its title wraps to.
    <div className="clay-scene h-full">
      <Card
        ref={tilt}
        elevation="md"
        className={cn(
          "clay-tilt group h-full overflow-hidden transition-all",
          resolved && "opacity-75",
        )}
      >
      <Link
        href={`/item/${item.id}`}
        className="flex h-full flex-col rounded-clay focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div className="relative aspect-[4/3] shrink-0 overflow-hidden bg-sunken">
          {item.imageUrl ? (
            <img
              src={item.imageUrl}
              // Screen readers get the title from the heading below; repeating it
              // here would announce the same words twice in a row.
              alt=""
              // The first row is above the fold; the rest should not compete
              // with it for bandwidth.
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              className="size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"
            />
          ) : (
            <CategoryPlaceholder category={item.category} />
          )}

          <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2">
            <ItemTypeBadge type={item.type} size="sm" />
            {item.status !== "active" && <ItemStatusBadge status={item.status} size="sm" />}
          </div>

          {/*
            Fixed black rather than bg-ink: `--fg` is near-white in dark mode, so
            an ink-tinted overlay became a pale badge with white text on it —
            measured 2.4:1 by the contrast audit. Black at 85% is dark enough for
            white text over any surface underneath, in either theme.
          */}
          {item.tagCode && (
            <span className="absolute bottom-3 right-3 rounded-pill bg-black/85 px-2.5 py-1 font-mono text-[0.6875rem] font-bold tracking-wider text-white">
              <span className="sr-only">Desk tag </span>
              {item.tagCode}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-5">
          {/*
            h2, not h3: these sit directly under the page's single h1, and a
            skipped level breaks heading-based navigation for screen-reader users,
            who use it as the primary way to move through a list like this.
          */}
          <h2 className="mb-1.5 line-clamp-2 font-display text-lg font-bold leading-snug text-ink transition-colors group-hover:text-primary-strong">
            {item.title}
          </h2>

          <p className="mb-4 line-clamp-2 flex-1 text-sm leading-relaxed text-muted">
            {item.description}
          </p>

          {/* The icon lives inside each <dt>: a <div> in a <dl> may contain only
              <dt> and <dd>, so an icon as a third sibling breaks the pairing. */}
          <dl className="space-y-1.5 text-xs text-muted">
            <div className="flex items-center gap-1.5">
              <dt className="flex shrink-0 items-center">
                <MapPin className="size-3.5" aria-hidden="true" />
                <span className="sr-only">Location</span>
              </dt>
              <dd className="truncate">{item.zoneLabel ?? item.location}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="flex shrink-0 items-center">
                <Tag className="size-3.5" aria-hidden="true" />
                <span className="sr-only">Category</span>
              </dt>
              <dd className="truncate">{item.category}</dd>
            </div>
          </dl>

          <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-3 text-xs">
            <span className="truncate text-muted">
              {item.reporterName} · <time dateTime={item.createdAt}>{relativeTime(item.createdAt)}</time>
            </span>
            {item.claimCount > 0 && (
              <span className="flex shrink-0 items-center gap-1 font-bold text-primary-strong">
                <MessagesSquare className="size-3.5" aria-hidden="true" />
                {pluralise(item.claimCount, "claim")}
              </span>
            )}
          </div>
        </div>
      </Link>
      </Card>
    </div>
  );
}

/** Compact row for activity lists and admin tables. */
export function ItemRow({ item, action }: { item: Item; action?: React.ReactNode }) {
  return (
    <Card elevation="sm" className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <Link
        href={`/item/${item.id}`}
        className="flex min-w-0 flex-1 items-center gap-4 rounded-clay-sm focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
      >
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-clay-sm bg-sunken">
          {item.imageUrl ? (
            <img src={item.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            <CategoryPlaceholder category={item.category} />
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="mb-1 flex flex-wrap items-center gap-2">
            <ItemTypeBadge type={item.type} size="sm" />
            <ItemStatusBadge status={item.status} size="sm" />
          </span>
          <span className="block truncate font-bold text-ink">{item.title}</span>
          <span className="block truncate text-xs text-muted">
            {item.zoneLabel ?? item.location} · <time dateTime={item.createdAt}>{relativeTime(item.createdAt)}</time>
            {item.claimCount > 0 && ` · ${pluralise(item.claimCount, "claim")}`}
          </span>
        </span>
      </Link>

      {action && <div className="shrink-0">{action}</div>}
    </Card>
  );
}
