import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Transient messages.
 *
 * Two live regions, not one: successes and information are announced politely so
 * they never cut across what a user is reading, while failures are assertive
 * because they usually mean the thing the user just tried did not happen.
 *
 * Auto-dismiss is suspended while the pointer is over a toast or focus is inside
 * it, so a message cannot vanish mid-read or while someone is tabbing to its
 * dismiss button.
 */

type ToastTone = "success" | "error" | "info" | "warning";

interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastContextValue {
  toast: (toast: Omit<Toast, "id">) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<ToastTone, { icon: LucideIcon; accent: string; iconColor: string }> = {
  success: { icon: CheckCircle2, accent: "border-l-success", iconColor: "text-success" },
  error: { icon: XCircle, accent: "border-l-danger", iconColor: "text-danger" },
  warning: { icon: AlertTriangle, accent: "border-l-warning", iconColor: "text-warning" },
  info: { icon: Info, accent: "border-l-primary", iconColor: "text-primary" },
};

const DISMISS_AFTER_MS = 6000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback((input: Omit<Toast, "id">) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-3), { ...input, id }]);
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      toast,
      success: (title, description) => toast({ tone: "success", title, description }),
      error: (title, description) => toast({ tone: "error", title, description }),
      info: (title, description) => toast({ tone: "info", title, description }),
    }),
    [toast],
  );

  const polite = toasts.filter((t) => t.tone !== "error");
  const assertive = toasts.filter((t) => t.tone === "error");

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/*
        Bottom-right on desktop, bottom-centre on mobile.

        Anchored top-right it covered the header controls, and then the top of
        the right-hand column — which on the handover screen is the panel holding
        the code entry, the single most important thing on the page. The bottom
        of that column is consistently empty, so messages land in dead space.
      */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-3 p-4 sm:inset-x-auto sm:bottom-0 sm:right-0 sm:items-end">
        <div aria-live="polite" aria-atomic="false" className="contents">
          {polite.map((item) => (
            <ToastCard key={item.id} toast={item} onDismiss={dismiss} />
          ))}
        </div>
        <div aria-live="assertive" aria-atomic="false" className="contents">
          {assertive.map((item) => (
            <ToastCard key={item.id} toast={item} onDismiss={dismiss} />
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const style = TONE_STYLES[toast.tone];
  const Icon = style.icon;

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), DISMISS_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [paused, toast.id, onDismiss]);

  return (
    <div
      className={cn(
        "clay pointer-events-auto flex w-full max-w-sm animate-rise gap-3 border-l-4 p-4",
        style.accent,
      )}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", style.iconColor)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink">{toast.title}</p>
        {toast.description && (
          <p className="mt-1 text-balance-pretty text-sm leading-relaxed text-muted">
            {toast.description}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label={`Dismiss: ${toast.title}`}
        className="tap-target -m-1 h-fit rounded-clay-sm p-1 text-subtle transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return context;
}
