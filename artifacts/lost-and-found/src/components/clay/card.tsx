import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Elevation = "sm" | "md" | "lg" | "well";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevation?: Elevation;
  /** Adds hover lift and press response. Only for cards that are themselves clickable. */
  interactive?: boolean;
}

const elevationClass: Record<Elevation, string> = {
  sm: "clay-sm",
  md: "clay",
  lg: "clay-lg",
  well: "clay-well",
};

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, elevation = "md", interactive = false, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        elevationClass[elevation],
        interactive && "clay-interactive cursor-pointer",
        className,
      )}
      {...props}
    />
  );
});

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function CardHeader({ className, ...props }, ref) {
    return <div ref={ref} className={cn("p-6 pb-4", className)} {...props} />;
  },
);

export const CardTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  function CardTitle({ className, ...props }, ref) {
    return (
      <h2
        ref={ref}
        className={cn("font-display text-xl font-bold text-ink text-balance-pretty", className)}
        {...props}
      />
    );
  },
);

export const CardDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  function CardDescription({ className, ...props }, ref) {
    return (
      <p ref={ref} className={cn("mt-1.5 text-sm text-muted text-balance-pretty", className)} {...props} />
    );
  },
);

export const CardBody = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function CardBody({ className, ...props }, ref) {
    return <div ref={ref} className={cn("px-6 pb-6", className)} {...props} />;
  },
);

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function CardFooter({ className, ...props }, ref) {
    return (
      <div
        ref={ref}
        className={cn("flex flex-wrap items-center gap-3 border-t border-line/70 px-6 py-4", className)}
        {...props}
      />
    );
  },
);
