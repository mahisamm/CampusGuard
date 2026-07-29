import * as Popover from "@radix-ui/react-popover";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  KeyRound,
  MessageSquare,
  Scale,
  Sparkles,
  Timer,
  Trophy,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/clay/button";
import { useToast } from "@/components/clay/toast";
import { useMarkNotificationsRead, useNotifications } from "@/lib/queries";
import { useRealtime } from "@/lib/realtime";
import type { NotificationType } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";

const ICONS: Record<NotificationType, LucideIcon> = {
  claim_received: Bell,
  claim_accepted: CheckCircle2,
  claim_rejected: XCircle,
  otp_issued: KeyRound,
  handover_complete: CheckCircle2,
  message_received: MessageSquare,
  match_found: Sparkles,
  item_aging: Timer,
  dispute_opened: Scale,
  dispute_resolved: Scale,
  trust_earned: Trophy,
};

export function NotificationBell({ enabled }: { enabled: boolean }) {
  const { data } = useNotifications(enabled);
  const markRead = useMarkNotificationsRead();
  const { latest, clearLatest, state } = useRealtime();
  const toast = useToast();
  const [, navigate] = useLocation();

  // Surface an arriving notification immediately; the bell alone is easy to miss
  // when the user is looking at the middle of the page.
  useEffect(() => {
    if (!latest) return;
    toast.toast({ tone: "info", title: latest.title, description: latest.body });
    clearLatest();
  }, [latest, toast, clearLatest]);

  const unread = data?.unreadCount ?? 0;
  const items = data?.items ?? [];

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <Bell aria-hidden="true" />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 grid min-w-5 place-items-center rounded-pill bg-danger px-1 text-[0.625rem] font-bold text-danger-fg shadow-clay-sm"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={10}
          className="clay-lg z-50 w-[min(24rem,calc(100vw-2rem))] p-0 data-[state=open]:animate-pop"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line/70 p-4">
            <h2 className="font-display text-lg font-bold text-ink">Notifications</h2>
            <div className="flex items-center gap-2">
              {/* Connection status is worth showing: if the socket is down the
                  user is looking at data that is no longer arriving live. */}
              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-pill px-2 py-1 text-[0.6875rem] font-bold",
                  state === "live" ? "bg-success-soft text-success-strong" : "bg-sunken text-subtle",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 rounded-pill",
                    state === "live" ? "bg-success" : "bg-subtle",
                  )}
                />
                {state === "live" ? "Live" : "Offline"}
              </span>
              {unread > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => markRead.mutate()}
                  loading={markRead.isPending}
                >
                  <CheckCheck aria-hidden="true" />
                  Mark all read
                </Button>
              )}
            </div>
          </div>

          <div className="max-h-[26rem] overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">
                Nothing yet. You will hear from us when someone claims your item or a match turns up.
              </p>
            ) : (
              <ul className="divide-y divide-line/60">
                {items.map((notification) => {
                  const Icon = ICONS[notification.type] ?? Bell;
                  return (
                    <li key={notification.id}>
                      <button
                        type="button"
                        onClick={() => notification.linkUrl && navigate(notification.linkUrl)}
                        className={cn(
                          "flex w-full gap-3 p-4 text-left transition-colors hover:bg-sunken/60",
                          "focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                          !notification.read && "bg-primary-soft/40",
                        )}
                      >
                        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-pill bg-surface shadow-clay-sm">
                          <Icon className="size-4 text-primary" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start gap-2">
                            <span className="flex-1 font-bold text-ink">{notification.title}</span>
                            {!notification.read && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="mt-1.5 size-2 shrink-0 rounded-pill bg-primary"
                                />
                                <span className="sr-only">Unread</span>
                              </>
                            )}
                          </span>
                          <span className="mt-1 block text-balance-pretty text-sm leading-relaxed text-muted">
                            {notification.body}
                          </span>
                          <span className="mt-1.5 block text-xs text-subtle">
                            {relativeTime(notification.createdAt)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
