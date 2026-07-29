import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * The clay button.
 *
 * Depth communicates affordance, but never state on its own: each variant also
 * changes colour on hover and press, so the control remains readable to anyone
 * who cannot perceive the shadow shift, and in forced-colors mode where shadows
 * are discarded entirely.
 */
const buttonVariants = cva(
  [
    "relative inline-flex items-center justify-center gap-2 font-bold",
    "select-none whitespace-nowrap",
    "transition-[transform,box-shadow,background-color,color] duration-200",
    "focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
    "disabled:pointer-events-none disabled:opacity-55 disabled:saturate-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-fg shadow-clay hover:bg-primary/92 hover:-translate-y-0.5 hover:shadow-clay-lg active:translate-y-px active:shadow-clay-pressed active:bg-primary/85",
        secondary:
          "bg-surface text-ink shadow-clay hover:-translate-y-0.5 hover:shadow-clay-lg hover:bg-raised active:translate-y-px active:shadow-clay-pressed active:bg-sunken",
        success:
          "bg-success text-success-fg shadow-clay hover:bg-success/92 hover:-translate-y-0.5 hover:shadow-clay-lg active:translate-y-px active:shadow-clay-pressed",
        danger:
          "bg-danger text-danger-fg shadow-clay hover:bg-danger/92 hover:-translate-y-0.5 hover:shadow-clay-lg active:translate-y-px active:shadow-clay-pressed",
        // Quiet actions still get a visible surface on hover, so they are
        // discoverable rather than invisible until moused over by luck.
        ghost:
          "bg-transparent text-muted hover:bg-surface hover:text-ink hover:shadow-clay-sm active:shadow-clay-pressed",
        outline:
          "bg-transparent text-ink border-2 border-line-strong hover:bg-surface hover:border-primary hover:text-primary-strong active:shadow-clay-pressed",
      },
      size: {
        sm: "h-9 px-3.5 text-sm rounded-clay-sm [&_svg]:size-4",
        md: "h-11 px-5 text-[0.9375rem] rounded-clay-sm [&_svg]:size-[1.125rem]",
        lg: "h-14 px-7 text-base rounded-clay [&_svg]:size-5",
        // Icon sizes meet the 44px minimum target from WCAG 2.2 (2.5.8).
        icon: "size-11 rounded-clay-sm [&_svg]:size-5",
        "icon-sm": "size-9 rounded-clay-sm [&_svg]:size-4",
      },
      block: { true: "w-full", false: "" },
    },
    defaultVariants: { variant: "primary", size: "md", block: false },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  /** Announced to assistive tech while `loading`; defaults to a generic phrase. */
  loadingLabel?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    block,
    asChild = false,
    loading = false,
    loadingLabel = "Working",
    disabled,
    children,
    ...props
  },
  ref,
) {
  const Component = asChild ? Slot : "button";

  return (
    <Component
      ref={ref}
      className={cn(buttonVariants({ variant, size, block }), className)}
      // aria-busy tells a screen reader the control is mid-action; without it a
      // spinner is a purely visual change that gets announced as nothing at all.
      aria-busy={loading || undefined}
      disabled={asChild ? undefined : disabled || loading}
      {...props}
    >
      {loading && !asChild ? (
        <>
          <Loader2 className="animate-spin" aria-hidden="true" />
          <span className="sr-only">{loadingLabel}</span>
          <span aria-hidden={size === "icon" || size === "icon-sm" ? "true" : undefined}>
            {size === "icon" || size === "icon-sm" ? null : children}
          </span>
        </>
      ) : (
        children
      )}
    </Component>
  );
});

export { buttonVariants };
