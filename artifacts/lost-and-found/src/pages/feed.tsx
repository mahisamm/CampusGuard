import { Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ItemCard } from "@/components/app/item-card";
import { Button } from "@/components/clay/button";
import { Card } from "@/components/clay/card";
import { EmptyState, ErrorPanel, SkeletonCard } from "@/components/clay/feedback";
import { ClaySearchScene } from "@/components/clay/clay-3d";
import { Label, Select } from "@/components/clay/field";
import { Segmented } from "@/components/clay/segmented";
import { useFeed, useZones } from "@/lib/queries";
import { cn, pluralise } from "@/lib/utils";

const CATEGORIES = [
  "Electronics",
  "Bags",
  "Clothing",
  "Books",
  "Keys",
  "ID Cards",
  "Wallets",
  "Documents",
  "Jewellery",
  "Accessories",
  "Sports Equipment",
  "Other",
];

export default function FeedPage() {
  const [type, setType] = useState<"all" | "lost" | "found">("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [category, setCategory] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [includeResolved, setIncludeResolved] = useState(false);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const { data: zones } = useZones();

  // Search hits the server, so it is debounced; the previous build filtered an
  // already-loaded page in the browser, which silently searched only the twelve
  // items currently on screen.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const filters = useMemo(
    () => ({
      type: type === "all" ? undefined : type,
      category: category || undefined,
      zoneId: zoneId ? Number(zoneId) : undefined,
      q: debouncedQuery || undefined,
      includeResolved,
      page,
      limit: 12,
    }),
    [type, category, zoneId, debouncedQuery, includeResolved, page],
  );

  const { data, isPending, isError, refetch, isPlaceholderData } = useFeed(filters);

  const activeFilterCount =
    (category ? 1 : 0) + (zoneId ? 1 : 0) + (includeResolved ? 1 : 0);

  function clearFilters() {
    setCategory("");
    setZoneId("");
    setIncludeResolved(false);
    setPage(1);
  }

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Explore</h1>
          <p className="mt-1 text-muted">
            Everything reported on campus. Search by what it looks like, not just its name.
          </p>
        </div>
        <Button asChild className="hidden sm:inline-flex">
          <Link href="/report">
            <Plus aria-hidden="true" />
            Report an item
          </Link>
        </Button>
      </header>

      {/* ---------------------------------------------------------------- */}
      {/* Filters                                                           */}
      {/* ---------------------------------------------------------------- */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Filter by item type"
            value={type}
            onChange={(next) => {
              setType(next);
              setPage(1);
            }}
            options={[
              { value: "all", label: "Everything" },
              { value: "lost", label: "Lost" },
              { value: "found", label: "Found" },
            ]}
          />

          <div className="relative min-w-[12rem] flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-subtle"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Black bag, red case, silver bottle…"
              aria-label="Search items by description"
              className="clay-well h-12 w-full border-2 border-transparent pl-11 pr-4 text-ink placeholder:text-subtle transition-colors focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
            />
          </div>

          <Button
            variant={filtersOpen ? "secondary" : "ghost"}
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="feed-filters"
          >
            <SlidersHorizontal aria-hidden="true" />
            Filters
            {activeFilterCount > 0 && (
              <span className="rounded-pill bg-primary px-2 py-0.5 text-xs text-primary-fg">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>

        {filtersOpen && (
          <Card id="feed-filters" elevation="sm" className="animate-rise p-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="filter-category">Category</Label>
                <Select
                  id="filter-category"
                  value={category}
                  onChange={(event) => {
                    setCategory(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Any category</option>
                  {CATEGORIES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="filter-zone">Campus location</Label>
                <Select
                  id="filter-zone"
                  value={zoneId}
                  onChange={(event) => {
                    setZoneId(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Anywhere on campus</option>
                  {zones?.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex items-end">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={includeResolved}
                    onChange={(event) => {
                      setIncludeResolved(event.target.checked);
                      setPage(1);
                    }}
                    className="size-5 accent-[hsl(var(--primary))]"
                  />
                  Include returned items
                </label>
              </div>
            </div>

            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="mt-4">
                <X aria-hidden="true" />
                Clear filters
              </Button>
            )}
          </Card>
        )}
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Results                                                           */}
      {/* ---------------------------------------------------------------- */}

      {/* Announced politely so a screen-reader user learns the result count
          changed after filtering, without the list stealing focus. */}
      <p aria-live="polite" className="text-sm font-semibold text-muted">
        {isPending
          ? "Loading items…"
          : isError
            ? "Could not load items."
            : `${pluralise(data?.total ?? 0, "item")} found`}
      </p>

      {isError ? (
        <ErrorPanel
          message="We could not load the feed just now."
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          art={<ClaySearchScene />}
          title={debouncedQuery || activeFilterCount ? "Nothing matches that" : "Nothing here yet"}
          description={
            debouncedQuery || activeFilterCount
              ? "Try a broader search, or clear the filters. Describing what the item looks like usually works better than its brand."
              : "Be the first — report something you have lost, or hand in something you found."
          }
          action={
            debouncedQuery || activeFilterCount ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  clearFilters();
                }}
              >
                Clear search and filters
              </Button>
            ) : (
              <Button asChild>
                <Link href="/report">Report an item</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <ul
            className={cn(
              "grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3",
              // Dim while the next page loads rather than blanking the list,
              // so the layout does not jump.
              isPlaceholderData && "opacity-60",
            )}
          >
            {items.map((item, index) => (
              <li key={item.id}>
                <ItemCard item={item} priority={index < 3} />
              </li>
            ))}
          </ul>

          {(data?.totalPages ?? 1) > 1 && (
            <nav
              aria-label="Feed pages"
              className="flex items-center justify-center gap-3 pt-4"
            >
              <Button
                variant="secondary"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
              >
                Previous
              </Button>
              <span className="text-sm font-bold text-muted" aria-current="page">
                Page {data?.page} of {data?.totalPages}
              </span>
              <Button
                variant="secondary"
                onClick={() => setPage((current) => current + 1)}
                disabled={!data?.hasMore}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}

      {/*
        Mobile compose button. Sits above the bottom navigation.
        Hidden on the empty, unfiltered feed: that state already shows its own
        "Report an item" button front and centre, and the two used to overlap.
      */}
      {!(items.length === 0 && !debouncedQuery && !activeFilterCount) && (
        <Link
          href="/report"
          aria-label="Report an item"
          className="fixed bottom-24 right-4 z-30 grid size-14 place-items-center rounded-pill bg-primary text-primary-fg shadow-clay-lg transition-transform active:scale-95 focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2 sm:hidden"
        >
          <Plus className="size-6" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
