import { cva, type VariantProps } from "class-variance-authority";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HandCoins,
  KeyRound,
  PackageSearch,
  Scale,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import type { ClaimStatus, ItemStatus, ItemType } from "@/lib/types";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-pill font-bold leading-none whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-sunken text-muted",
        primary: "bg-primary-soft text-primary-strong",
        success: "bg-success-soft text-success-strong",
        warning: "bg-warning-soft text-warning-strong",
        danger: "bg-danger-soft text-danger-strong",
        solid: "bg-primary text-primary-fg shadow-clay-sm",
      },
      size: {
        sm: "px-2.5 py-1 text-[0.6875rem] [&_svg]:size-3",
        md: "px-3 py-1.5 text-xs [&_svg]:size-3.5",
      },
    },
    defaultVariants: { tone: "neutral", size: "md" },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  icon?: LucideIcon;
}

export function Badge({ className, tone, size, icon: Icon, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone, size }), className)} {...props}>
      {Icon && <Icon aria-hidden="true" />}
      {children}
    </span>
  );
}

/**
 * Status pills.
 *
 * Every one carries a word and an icon, not just a colour. Status is the single
 * most important thing on a card, and colour alone excludes roughly one in
 * twelve men from reading it.
 */

type Descriptor = {
  label: string;
  tone: NonNullable<BadgeProps["tone"]>;
  icon: LucideIcon;
};

const ITEM_STATUS: Record<ItemStatus, Descriptor> = {
  active: { label: "Open", tone: "primary", icon: PackageSearch },
  claimed: { label: "Being collected", tone: "warning", icon: HandCoins },
  returned: { label: "Returned", tone: "success", icon: CheckCircle2 },
  aging: { label: "Waiting a while", tone: "warning", icon: Clock },
  unclaimed: { label: "Unclaimed", tone: "danger", icon: AlertTriangle },
  archived: { label: "Closed", tone: "neutral", icon: XCircle },
};

const CLAIM_STATUS: Record<ClaimStatus, Descriptor> = {
  pending: { label: "Awaiting review", tone: "warning", icon: Clock },
  accepted: { label: "Accepted", tone: "primary", icon: CheckCircle2 },
  awaiting_handover: { label: "Handover in progress", tone: "primary", icon: KeyRound },
  verified: { label: "Returned", tone: "success", icon: CheckCircle2 },
  rejected: { label: "Declined", tone: "danger", icon: XCircle },
  cancelled: { label: "Withdrawn", tone: "neutral", icon: XCircle },
  disputed: { label: "Under review", tone: "danger", icon: Scale },
};

export function ItemStatusBadge({ status, size }: { status: ItemStatus; size?: BadgeProps["size"] }) {
  const descriptor = ITEM_STATUS[status] ?? ITEM_STATUS.active;
  return (
    <Badge tone={descriptor.tone} size={size} icon={descriptor.icon}>
      {descriptor.label}
    </Badge>
  );
}

export function ClaimStatusBadge({ status, size }: { status: ClaimStatus; size?: BadgeProps["size"] }) {
  const descriptor = CLAIM_STATUS[status] ?? CLAIM_STATUS.pending;
  return (
    <Badge tone={descriptor.tone} size={size} icon={descriptor.icon}>
      {descriptor.label}
    </Badge>
  );
}

/** Lost and found are the primary distinction on the feed, so they get strong colour. */
export function ItemTypeBadge({ type, size }: { type: ItemType; size?: BadgeProps["size"] }) {
  return type === "lost" ? (
    <Badge tone="danger" size={size} icon={PackageSearch}>
      Lost
    </Badge>
  ) : (
    <Badge tone="success" size={size} icon={HandCoins}>
      Found
    </Badge>
  );
}
