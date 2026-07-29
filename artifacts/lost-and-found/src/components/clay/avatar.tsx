import { cn, avatarTint } from "@/lib/utils";

const SIZES = {
  sm: "size-8 text-xs",
  md: "size-11 text-sm",
  lg: "size-14 text-base",
} as const;

/**
 * Initials avatar.
 *
 * There are no profile photographs in this product, so the avatar is decorative:
 * it is hidden from assistive technology and the name is always rendered as real
 * text beside it. Announcing "PN" adds nothing for a screen-reader user.
 */
export function Avatar({
  name,
  initials,
  size = "md",
  className,
}: {
  name: string;
  initials?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const text = initials ?? name.slice(0, 1).toUpperCase();

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-pill font-bold text-white shadow-clay-sm",
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: avatarTint(name) }}
    >
      {text}
    </span>
  );
}

/** Avatar plus name and an optional supporting line. */
export function PersonChip({
  name,
  initials,
  meta,
  size = "md",
  className,
}: {
  name: string;
  initials?: string;
  meta?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-3", className)}>
      <Avatar name={name} initials={initials} size={size} />
      <span className="min-w-0">
        <span className="block truncate font-bold text-ink">{name}</span>
        {meta && <span className="block truncate text-xs text-muted">{meta}</span>}
      </span>
    </span>
  );
}
