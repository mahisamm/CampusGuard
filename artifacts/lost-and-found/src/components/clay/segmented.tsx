import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/**
 * Segmented control — a carved track with one raised, selected segment.
 *
 * Implemented as a radio group rather than a row of buttons: arrow keys move
 * between options, only the selected one is a tab stop, and the current choice
 * is announced. A set of plain buttons gives none of that, and the previous
 * filter row was exactly that.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Describes the whole group, e.g. "Filter items by type". */
  label: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("clay-well inline-flex gap-1 p-1.5", className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            // Roving tabindex: the group is one tab stop, arrows move within it.
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const index = options.findIndex((o) => o.value === value);
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % options.length
                  : (index - 1 + options.length) % options.length;
              onChange(options[next].value);
            }}
            className={cn(
              // whitespace-nowrap: a two-word label wrapping makes the whole
              // track taller than every other segment in the row.
              "relative min-h-11 flex-1 whitespace-nowrap rounded-clay-sm px-4 py-2 text-sm font-bold transition-all duration-200",
              "focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
              selected
                ? "bg-surface text-primary-strong shadow-clay-sm"
                : "text-muted hover:bg-surface/60 hover:text-ink",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <>
                {/*
                  The badge is decorative here: rendered as a sibling it would be
                  read straight onto the end of the label ("Needs you1"). The
                  separated sr-only text keeps the announcement intelligible.
                */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "ml-2 rounded-pill px-1.5 py-0.5 text-[0.6875rem] tabular-nums",
                    selected ? "bg-primary-soft text-primary-strong" : "bg-sunken text-subtle",
                  )}
                >
                  {option.count}
                </span>
                <span className="sr-only">, {option.count} items</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
