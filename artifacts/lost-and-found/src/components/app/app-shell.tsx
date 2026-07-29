import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Activity,
  ClipboardList,
  Compass,
  LifeBuoy,
  LogOut,
  PlusCircle,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Avatar } from "@/components/clay/avatar";
import { Button } from "@/components/clay/button";
import { NotificationBell } from "./notification-bell";
import { ThemeToggle } from "./theme";
import { useLogout, useMatches } from "@/lib/queries";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export function AppShell({ user, children }: { user: User; children: ReactNode }) {
  const [location, navigate] = useLocation();
  const logout = useLogout();
  const { data: matches } = useMatches();
  const mainRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLParagraphElement>(null);

  const nav: NavItem[] = [
    { href: "/feed", label: "Explore", icon: Compass },
    { href: "/report", label: "Report", icon: PlusCircle },
    { href: "/matches", label: "Matches", icon: Sparkles, badge: matches?.length },
    { href: "/activity", label: "Activity", icon: Activity },
  ];

  const secondary: NavItem[] = [
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
    { href: "/support", label: "Help", icon: LifeBuoy },
  ];

  if (user.isStaff) secondary.unshift({ href: "/desk", label: "Front desk", icon: ClipboardList });
  if (user.isAdmin) secondary.unshift({ href: "/admin", label: "Admin", icon: ShieldCheck });

  /*
   * Announce navigation.
   *
   * A client-side route change swaps the content without any of the signals a
   * real page load gives a screen reader. Moving focus to the new page's label
   * both announces where the user has arrived and puts the tab sequence at the
   * top of the new content rather than wherever the old link happened to be.
   */
  useEffect(() => {
    headingRef.current?.focus();
    mainRef.current?.scrollTo({ top: 0 });
  }, [location]);

  const currentLabel =
    [...nav, ...secondary].find((item) => location.startsWith(item.href))?.label ?? "CampusGuard";

  return (
    <div className="flex min-h-dvh bg-base">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* ---------------------------------------------------------------- */}
      {/* Desktop sidebar                                                   */}
      {/* ---------------------------------------------------------------- */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col gap-6 p-5 lg:flex">
        <Link href="/feed" className="flex items-center gap-3 rounded-clay p-2">
          <Logo className="size-11" />
          <span>
            <span className="block font-display text-xl font-bold leading-tight text-ink">
              CampusGuard
            </span>
            <span className="block truncate text-xs font-semibold text-muted">
              {user.organizationName ?? "Lost & found"}
            </span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex-1 space-y-1.5">
          {nav.map((item) => (
            <NavLink key={item.href} item={item} active={location.startsWith(item.href)} />
          ))}

          <hr className="my-4 border-line/60" />

          {secondary.map((item) => (
            <NavLink key={item.href} item={item} active={location.startsWith(item.href)} />
          ))}
        </nav>

        <ProfileMenu user={user} onSignOut={() => logout.mutate()} navigate={navigate} />
      </aside>

      {/* ---------------------------------------------------------------- */}
      {/* Main column                                                       */}
      {/* ---------------------------------------------------------------- */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line/50 bg-base/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
            <Link href="/feed" className="flex items-center gap-2.5 lg:hidden">
              <Logo className="size-9" />
              <span className="font-display text-lg font-bold text-ink">CampusGuard</span>
            </Link>

            {/*
              The landing target for a route change: focusing it announces where
              the user has arrived and moves the tab sequence to the top of the new
              content, neither of which a client-side navigation does on its own.

              Visually hidden because every page already renders this as its own
              <h1>; showing it here too would put the same words on screen twice.
              tabIndex={-1} keeps it programmatically focusable without adding a
              tab stop.
            */}
            <p ref={headingRef} tabIndex={-1} className="sr-only">
              {currentLabel}
            </p>
            <div className="flex-1" />

            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle className="hidden sm:inline-flex" />
              <NotificationBell enabled />
              <div className="lg:hidden">
                <ProfileMenu user={user} onSignOut={() => logout.mutate()} navigate={navigate} compact />
              </div>
            </div>
          </div>
        </header>

        <main
          ref={mainRef}
          id="main-content"
          className="flex-1 pb-28 lg:pb-10"
          // Not a landmark label duplicate: this is the single main region.
        >
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</div>
        </main>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Mobile bottom navigation                                          */}
      {/* ---------------------------------------------------------------- */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line/50 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch">
          {nav.map((item) => {
            const active = location.startsWith(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[0.6875rem] font-bold transition-colors",
                    "focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    active ? "text-primary-strong" : "text-muted",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-9 place-items-center rounded-clay-sm transition-all",
                      active && "bg-primary-soft shadow-clay-sm",
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {item.label}
                  {item.badge ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute right-[22%] top-1.5 size-2 rounded-pill bg-danger"
                      />
                      <span className="sr-only">, {item.badge} waiting</span>
                    </>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-clay-sm px-4 py-2.5 text-sm font-bold transition-all duration-200",
        "focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
        active
          ? "bg-primary text-primary-fg shadow-clay"
          : "text-muted hover:bg-surface hover:text-ink hover:shadow-clay-sm",
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span className="flex-1 truncate">{item.label}</span>
      {item.badge ? (
        <span
          className={cn(
            "rounded-pill px-2 py-0.5 text-xs tabular-nums",
            active ? "bg-primary-fg/20 text-primary-fg" : "bg-primary-soft text-primary-strong",
          )}
        >
          {item.badge}
        </span>
      ) : null}
    </Link>
  );
}

function ProfileMenu({
  user,
  onSignOut,
  navigate,
  compact = false,
}: {
  user: User;
  onSignOut: () => void;
  navigate: (to: string) => void;
  compact?: boolean;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {compact ? (
          <Button variant="ghost" size="icon" aria-label={`Account menu for ${user.name}`}>
            <Avatar name={user.name} initials={user.initials} size="sm" />
          </Button>
        ) : (
          <button
            type="button"
            className="clay flex w-full items-center gap-3 p-3 text-left transition-all hover:shadow-clay-lg focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            <Avatar name={user.name} initials={user.initials} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-ink">{user.name}</span>
              <span className="block truncate text-xs text-muted">
                {user.trustScore} trust points
              </span>
            </span>
          </button>
        )}
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="clay-lg z-50 w-60 p-2 data-[state=open]:animate-pop"
        >
          <div className="border-b border-line/60 px-3 pb-3 pt-2">
            <p className="truncate font-bold text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
            <p className="mt-1 text-xs font-semibold capitalize text-primary-strong">{user.role}</p>
          </div>

          <div className="pt-2 sm:hidden">
            <div className="px-3 pb-2">
              <ThemeToggle />
            </div>
          </div>

          <DropdownMenu.Item
            onSelect={() => navigate("/settings")}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-clay-sm px-3 text-sm font-semibold text-ink outline-none data-[highlighted]:bg-sunken"
          >
            <Settings className="size-4" aria-hidden="true" />
            Settings
          </DropdownMenu.Item>

          <DropdownMenu.Item
            onSelect={onSignOut}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-clay-sm px-3 text-sm font-semibold text-danger-strong outline-none data-[highlighted]:bg-danger-soft"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
