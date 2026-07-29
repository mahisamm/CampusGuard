import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ComponentType } from "react";
import { Redirect, Route, Router, Switch, useLocation } from "wouter";
import { AppShell } from "@/components/app/app-shell";
import { ErrorBoundary } from "@/components/app/error-boundary";
import { ThemeProvider } from "@/components/app/theme";
import { LoadingPanel } from "@/components/clay/feedback";
import { ToastProvider } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { useMe } from "@/lib/queries";
import { RealtimeProvider } from "@/lib/realtime";
import type { User } from "@/lib/types";

import LandingPage from "@/pages/landing";
import LoginPage from "@/pages/auth/login";
import RegisterPage from "@/pages/auth/register";
import VerifyPage from "@/pages/auth/verify";
import FeedPage from "@/pages/feed";
import NotFoundPage from "@/pages/not-found";

// Heavier screens are split out so the first paint after sign-in does not carry
// the charting library or the admin console with it.
const ReportPage = lazy(() => import("@/pages/report"));
const ItemDetailPage = lazy(() => import("@/pages/item-detail"));
const ClaimPage = lazy(() => import("@/pages/claim"));
const ActivityPage = lazy(() => import("@/pages/activity"));
const MatchesPage = lazy(() => import("@/pages/matches"));
const LeaderboardPage = lazy(() => import("@/pages/leaderboard"));
const SupportPage = lazy(() => import("@/pages/support"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const DeskPage = lazy(() => import("@/pages/desk"));
const AdminPage = lazy(() => import("@/pages/admin"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retrying a 401 or a 403 just delays the inevitable and doubles the
      // load on an endpoint that has already refused.
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
    },
  },
});

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <Router base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Routes />
            </Router>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

function Routes() {
  const { data: user, isPending } = useMe();
  const [location] = useLocation();

  if (isPending) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <LoadingPanel label="Signing you in" />
      </div>
    );
  }

  // --- signed out ---------------------------------------------------------
  if (!user) {
    return (
      <Switch>
        <Route path="/" component={LandingPage} />
        <Route path="/login" component={LoginPage} />
        <Route path="/register" component={RegisterPage} />
        <Route path="/verify" component={VerifyPage} />
        {/*
          Preserve where they were headed so the sign-in returns them there
          rather than dumping everyone on the feed.
        */}
        <Route>
          <Redirect to={`/login?next=${encodeURIComponent(location)}`} replace />
        </Route>
      </Switch>
    );
  }

  // --- signed in ----------------------------------------------------------
  return (
    <RealtimeProvider enabled>
      <AppShell user={user}>
        <Suspense fallback={<LoadingPanel />}>
          <Switch>
            <Route path="/">
              <Redirect to="/feed" replace />
            </Route>
            <Route path="/login">
              <Redirect to="/feed" replace />
            </Route>
            <Route path="/register">
              <Redirect to="/feed" replace />
            </Route>

            <Route path="/feed" component={FeedPage} />
            <Route path="/report" component={ReportPage} />
            <Route path="/matches" component={MatchesPage} />
            <Route path="/activity" component={ActivityPage} />
            <Route path="/leaderboard" component={LeaderboardPage} />

            <Route path="/item/:id">{() => <ItemDetailPage user={user} />}</Route>
            <Route path="/claim/:id">{() => <ClaimPage user={user} />}</Route>
            <Route path="/support">{() => <SupportPage user={user} />}</Route>
            <Route path="/settings">{() => <SettingsPage user={user} />}</Route>

            <Route path="/desk">
              {() => <RoleGate allowed={user.isStaff} component={DeskPage} />}
            </Route>
            <Route path="/admin">
              {() => <RoleGate allowed={user.isAdmin} component={() => <AdminPage user={user} />} />}
            </Route>

            <Route component={NotFoundPage} />
          </Switch>
        </Suspense>
      </AppShell>
    </RealtimeProvider>
  );
}

/**
 * Client-side role gate.
 *
 * Convenience only — every one of these routes is independently enforced on the
 * server, so hiding the link is a courtesy and not the security boundary.
 */
function RoleGate({ allowed, component: Component }: { allowed: boolean; component: ComponentType }) {
  if (!allowed) return <Redirect to="/feed" replace />;
  return <Component />;
}
