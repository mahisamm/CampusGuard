import { cn } from "@/lib/utils";

/**
 * The mark: a shield (guard) enclosing a location pin (found here).
 *
 * Inline SVG rather than an image file so it inherits the clay shadow, follows
 * the theme, and never flashes an empty box on first paint.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-clay-sm bg-primary shadow-clay",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-[62%] text-primary-fg">
        <path
          d="M12 2.5 4.5 5.6v5.9c0 4.7 3.2 8.9 7.5 10 4.3-1.1 7.5-5.3 7.5-10V5.6L12 2.5Z"
          fill="currentColor"
          opacity="0.22"
        />
        <path
          d="M12 2.5 4.5 5.6v5.9c0 4.7 3.2 8.9 7.5 10 4.3-1.1 7.5-5.3 7.5-10V5.6L12 2.5Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="10.4" r="2.1" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M12 12.5v3.4"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
