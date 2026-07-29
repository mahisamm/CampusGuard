import { AlertCircle } from "lucide-react";
import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Form fields.
 *
 * The wiring that assistive tech depends on — label association, error and hint
 * description, invalid state — is handled by the {@link Field} wrapper rather
 * than left to each call site to remember. A field is either correct everywhere
 * or nowhere, and this makes it everywhere.
 */

interface FieldContextValue {
  controlId: string;
  hintId: string;
  errorId: string;
  hasError: boolean;
  hasHint: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

function useFieldContext(): FieldContextValue | null {
  return useContext(FieldContext);
}

export interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: ReactNode;
  /** Renders the label visually hidden but still announced. */
  labelHidden?: boolean;
}

export function Field({
  label,
  hint,
  error,
  required = false,
  className,
  children,
  labelHidden = false,
}: FieldProps) {
  const base = useId();
  const value: FieldContextValue = {
    controlId: `${base}-control`,
    hintId: `${base}-hint`,
    errorId: `${base}-error`,
    hasError: Boolean(error),
    hasHint: Boolean(hint),
    required,
  };

  return (
    <FieldContext.Provider value={value}>
      <div className={cn("space-y-2", className)}>
        <Label htmlFor={value.controlId} className={labelHidden ? "sr-only" : undefined}>
          {label}
          {required && (
            <>
              <span aria-hidden="true" className="ml-1 text-danger">
                *
              </span>
              <span className="sr-only"> (required)</span>
            </>
          )}
        </Label>

        {hint && (
          <p id={value.hintId} className="text-sm text-muted">
            {hint}
          </p>
        )}

        {children}

        {/*
          role="alert" so a validation failure is announced the moment it
          appears, rather than sitting silently below a field the user has
          already tabbed past.
        */}
        {error && (
          <p
            id={value.errorId}
            role="alert"
            className="flex items-start gap-1.5 text-sm font-semibold text-danger-strong"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}

function describedBy(context: FieldContextValue | null): string | undefined {
  if (!context) return undefined;
  const ids = [context.hasHint ? context.hintId : null, context.hasError ? context.errorId : null]
    .filter(Boolean)
    .join(" ");
  return ids || undefined;
}

export const Label = forwardRef<HTMLLabelElement, LabelHTMLAttributes<HTMLLabelElement>>(
  function Label({ className, ...props }, ref) {
    return (
      <label
        ref={ref}
        className={cn("block text-sm font-bold text-ink", className)}
        {...props}
      />
    );
  },
);

/*
 * The border is deliberately a real, visible line rather than `transparent`.
 *
 * A sunken clay well signals "type here" through its inset shadow, and a shadow
 * has no measurable contrast ratio — so a field whose only boundary was that
 * shadow did not satisfy SC 1.4.11 (3:1 for the visual information needed to
 * identify a control), and no automated pass could see the problem, because axe
 * does not evaluate box-shadow. `--border-strong` is held to 3:1 against every
 * surface a field can sit on.
 */
const controlBase =
  "w-full clay-well px-4 text-ink placeholder:text-subtle " +
  "border-2 border-line-strong transition-colors " +
  "hover:border-primary/60 " +
  "focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2 " +
  "aria-[invalid=true]:border-danger " +
  "disabled:cursor-not-allowed disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, id, ...props }, ref) {
    const context = useFieldContext();
    return (
      <input
        ref={ref}
        id={id ?? context?.controlId}
        aria-invalid={context?.hasError || undefined}
        aria-describedby={describedBy(context)}
        aria-required={context?.required || undefined}
        className={cn(controlBase, "h-12", className)}
        {...props}
      />
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, id, rows = 4, ...props }, ref) {
    const context = useFieldContext();
    return (
      <textarea
        ref={ref}
        id={id ?? context?.controlId}
        rows={rows}
        aria-invalid={context?.hasError || undefined}
        aria-describedby={describedBy(context)}
        aria-required={context?.required || undefined}
        className={cn(controlBase, "resize-y py-3 leading-relaxed", className)}
        {...props}
      />
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, id, children, ...props }, ref) {
    const context = useFieldContext();
    return (
      <select
        ref={ref}
        id={id ?? context?.controlId}
        aria-invalid={context?.hasError || undefined}
        aria-describedby={describedBy(context)}
        aria-required={context?.required || undefined}
        className={cn(controlBase, "h-12 cursor-pointer appearance-none bg-no-repeat pr-10", className)}
        style={{
          // Inline so the caret follows the current text colour in both themes;
          // a static asset would be invisible in one of them.
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
          backgroundPosition: "right 0.85rem center",
          backgroundSize: "1.1rem",
        }}
        {...props}
      >
        {children}
      </select>
    );
  },
);

/** Live character counter for length-limited inputs. */
export function CharacterCount({
  value,
  min,
  max,
}: {
  value: string;
  min?: number;
  max: number;
}) {
  const length = value.length;
  const belowMinimum = min !== undefined && length > 0 && length < min;
  const nearLimit = length > max * 0.9;

  return (
    <p
      className={cn(
        "text-right text-xs font-semibold tabular-nums",
        belowMinimum ? "text-warning-strong" : nearLimit ? "text-danger-strong" : "text-subtle",
      )}
      // Polite: a counter that interrupts on every keystroke is unusable.
      aria-live="polite"
    >
      {belowMinimum ? `${min - length} more characters needed` : `${length} / ${max}`}
    </p>
  );
}
