import { Building2, LogOut, Mail, ShieldCheck, Trophy, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "@/components/clay/avatar";
import { ThemeToggle } from "@/components/app/theme";
import { Button } from "@/components/clay/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/clay/card";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { useLogout, useToggleMfa } from "@/lib/queries";
import type { User } from "@/lib/types";
import { shortDate } from "@/lib/utils";

export default function SettingsPage({ user }: { user: User }) {
  const toggleMfa = useToggleMfa();
  const logout = useLogout();
  const toast = useToast();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold text-ink">Settings</h1>
        <p className="mt-1 text-muted">Your account and how this app behaves.</p>
      </header>

      <Card className="p-6">
        <div className="flex items-center gap-4">
          <Avatar name={user.name} initials={user.initials} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-bold text-ink">{user.name}</p>
            <p className="truncate text-sm text-muted">{user.email}</p>
            <p className="mt-1 text-xs font-bold capitalize text-primary-strong">
              {user.role}
              {user.department ? ` · ${user.department}` : ""}
            </p>
          </div>
        </div>

        {/*
          A <div> inside a <dl> may contain only <dt> and <dd> — an icon as a
          third sibling breaks the term/definition pairing that a screen reader
          relies on, and axe flags it. The icon therefore lives inside the <dt>,
          where it is decorative and the label reads normally.
        */}
        <dl className="mt-6 grid gap-4 border-t border-line/60 pt-5 sm:grid-cols-2">
          <SettingsFact icon={Building2} label="Campus">
            {user.organizationName ?? "Not set"}
          </SettingsFact>
          <SettingsFact icon={Trophy} label="Trust points">
            {user.trustScore}
          </SettingsFact>
          <SettingsFact icon={Mail} label="Member since" className="sm:col-span-2">
            {shortDate(user.createdAt)}
          </SettingsFact>
        </dl>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            Two-step verification
          </CardTitle>
        </CardHeader>
        <CardBody>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-sm text-balance-pretty text-sm leading-relaxed text-muted">
              Ask for a 6-digit email code at every sign-in, so a stolen password alone is not enough
              to reach your claims.
            </p>
            <Button
              variant={user.mfaEnabled ? "danger" : "primary"}
              loading={toggleMfa.isPending}
              onClick={async () => {
                const next = !user.mfaEnabled;
                try {
                  await toggleMfa.mutateAsync(next);
                  toast.success(
                    next ? "Two-step verification on" : "Two-step verification off",
                    next ? "We will email a code each time you sign in." : undefined,
                  );
                } catch (error) {
                  toast.error(
                    "Could not update two-step verification",
                    error instanceof ApiError ? error.message : undefined,
                  );
                }
              }}
            >
              {user.mfaEnabled ? "Turn off" : "Turn on"}
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Appearance</CardTitle>
        </CardHeader>
        <CardBody>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted">
              Follows your device by default, or pick one and stay on it.
            </p>
            <ThemeToggle />
          </div>
        </CardBody>
      </Card>

      <Button
        variant="ghost"
        block
        loading={logout.isPending}
        onClick={() => logout.mutate()}
        className="text-danger-strong"
      >
        <LogOut aria-hidden="true" />
        Sign out
      </Button>
    </div>
  );
}

/** One term/definition pair, with the icon inside the term so the <dl> stays valid. */
function SettingsFact({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-subtle">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 pl-6 text-sm font-semibold text-ink">{children}</dd>
    </div>
  );
}
