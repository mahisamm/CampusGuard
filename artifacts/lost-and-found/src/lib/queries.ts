/**
 * Server state.
 *
 * Query keys are grouped under {@link keys} so that a mutation can invalidate an
 * entire family in one call. Getting this wrong is what made the previous admin
 * screen show stale counts after a delete: it invalidated `["/api/admin/items"]`
 * while the query itself was registered under a different key entirely.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { api, qs } from "./api";
import type {
  AdminStats,
  Analytics,
  AuditEvent,
  AuthResponse,
  Claim,
  ClaimMessage,
  HandoverCode,
  Item,
  Leaderboard,
  Match,
  MyActivity,
  NotificationFeed,
  DemoAccount,
  OrganizationLookup,
  Page,
  SupportReply,
  UploadResult,
  User,
  Zone,
} from "./types";

export const keys = {
  me: ["me"] as const,
  demoAccounts: ["demo-accounts"] as const,
  items: ["items"] as const,
  item: (id: number) => ["items", id] as const,
  itemMatches: (id: number) => ["items", id, "matches"] as const,
  activity: ["activity"] as const,
  claim: (id: number) => ["claims", id] as const,
  messages: (id: number) => ["claims", id, "messages"] as const,
  zones: ["zones"] as const,
  matches: ["matches"] as const,
  notifications: ["notifications"] as const,
  leaderboard: ["leaderboard"] as const,
  adminStats: ["admin", "stats"] as const,
  adminAnalytics: ["admin", "analytics"] as const,
  adminItems: ["admin", "items"] as const,
  adminClaims: ["admin", "claims"] as const,
  adminDisputes: ["admin", "disputes"] as const,
  adminAudit: ["admin", "audit"] as const,
  adminMembers: ["admin", "members"] as const,
};

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export function useMe(options?: Partial<UseQueryOptions<User | null>>) {
  return useQuery<User | null>({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        return await api.get<User>("/api/auth/me");
      } catch {
        // 401 here means "signed out", which is an ordinary state, not an error.
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    ...options,
  });
}

/**
 * Seeded accounts for one-tap sign-in.
 *
 * Never retried and never treated as an error: on a production deployment this
 * returns an empty list, and a failure here must not put an error state on the
 * sign-in screen for a feature that is only ever a convenience.
 */
export function useDemoAccounts() {
  return useQuery<DemoAccount[]>({
    queryKey: keys.demoAccounts,
    queryFn: async () => {
      try {
        return await api.get<DemoAccount[]>("/api/demo-accounts");
      } catch {
        return [];
      }
    },
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useLookupOrganization() {
  return useMutation({
    mutationFn: (email: string) =>
      api.get<OrganizationLookup>(`/api/organizations/lookup${qs({ email })}`),
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: (body: {
      name: string;
      email: string;
      password: string;
      role: string;
      department?: string;
    }) => api.post<AuthResponse>("/api/auth/register", body),
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api.post<AuthResponse>("/api/auth/login", body),
  });
}

export function useVerifyCode(kind: "registration" | "login") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; code: string }) =>
      api.post<AuthResponse>(`/api/auth/verify-${kind}`, body),
    onSuccess: (data) => {
      if (data.user) queryClient.setQueryData(keys.me, data.user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post("/api/auth/logout"),
    // Clear regardless of outcome: if the server says the session is already
    // gone, the client must not keep showing a signed-in shell.
    onSettled: () => {
      queryClient.setQueryData(keys.me, null);
      queryClient.clear();
    },
  });
}

export function useToggleMfa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => api.post<User>(`/api/auth/mfa${qs({ enabled })}`),
    onSuccess: (user) => queryClient.setQueryData(keys.me, user),
  });
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export interface FeedFilters {
  type?: string;
  category?: string;
  zoneId?: number | null;
  q?: string;
  includeResolved?: boolean;
  page?: number;
  limit?: number;
}

export function useFeed(filters: FeedFilters) {
  return useQuery({
    queryKey: [...keys.items, filters],
    queryFn: () => api.get<Page<Item>>(`/api/items${qs({ ...filters })}`),
    placeholderData: (previous) => previous,
  });
}

export function useItem(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.item(id),
    queryFn: () => api.get<Item>(`/api/items/${id}`),
    enabled: enabled && Number.isFinite(id),
  });
}

export function useItemMatches(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.itemMatches(id),
    queryFn: () => api.get<Match[]>(`/api/items/${id}/matches`),
    enabled: enabled && Number.isFinite(id),
  });
}

export function useZones() {
  return useQuery({
    queryKey: keys.zones,
    queryFn: () => api.get<Zone[]>("/api/zones"),
    // Campus geography changes about once a year.
    staleTime: 30 * 60_000,
  });
}

export function useCreateItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<Item>("/api/items", body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.items });
      queryClient.invalidateQueries({ queryKey: keys.activity });
      // A new report may have produced matches on both sides.
      queryClient.invalidateQueries({ queryKey: keys.matches });
    },
  });
}

export function useDeleteItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.del(`/api/items/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.items });
      queryClient.invalidateQueries({ queryKey: keys.activity });
      queryClient.invalidateQueries({ queryKey: keys.matches });
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
  });
}

export function useUploadImage() {
  return useMutation({
    mutationFn: (file: File) => api.upload<UploadResult>("/api/attachments", file),
  });
}

// ---------------------------------------------------------------------------
// Claims
// ---------------------------------------------------------------------------

export function useActivity() {
  return useQuery({
    queryKey: keys.activity,
    queryFn: () => api.get<MyActivity>("/api/claims/my"),
  });
}

export function useClaim(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.claim(id),
    queryFn: () => api.get<Claim>(`/api/claims/${id}`),
    enabled: enabled && Number.isFinite(id),
  });
}

export function useClaimMessages(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.messages(id),
    queryFn: () => api.get<ClaimMessage[]>(`/api/claims/${id}/messages`),
    enabled: enabled && Number.isFinite(id),
  });
}

export function useCreateClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { itemId: number; message: string }) =>
      api.post<Claim>("/api/claims", body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.items });
      queryClient.invalidateQueries({ queryKey: keys.activity });
    },
  });
}

/** Every claim action shares one invalidation set, so no screen goes stale. */
function useClaimAction<TBody = void, TResult = Claim>(
  path: (id: number) => string,
  method: "post" = "post",
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body?: TBody }) =>
      api[method]<TResult>(path(id), body),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: keys.claim(variables.id) });
      queryClient.invalidateQueries({ queryKey: keys.messages(variables.id) });
      queryClient.invalidateQueries({ queryKey: keys.activity });
      queryClient.invalidateQueries({ queryKey: keys.items });
      queryClient.invalidateQueries({ queryKey: keys.notifications });
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
  });
}

export const useAcceptClaim = () => useClaimAction((id) => `/api/claims/${id}/accept`);
export const useRejectClaim = () => useClaimAction((id) => `/api/claims/${id}/reject`);
export const useCancelClaim = () => useClaimAction((id) => `/api/claims/${id}/cancel`);
export const useDisputeClaim = () =>
  useClaimAction<{ reason: string }>((id) => `/api/claims/${id}/dispute`);
export const useVerifyHandover = () =>
  useClaimAction<{ code: string }>((id) => `/api/claims/${id}/verify-handover`);
export const useIssueHandoverCode = () =>
  useClaimAction<void, HandoverCode>((id) => `/api/claims/${id}/handover-code`);

export function useSendMessage(claimId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) =>
      api.post<ClaimMessage>(`/api/claims/${claimId}/messages`, { text }),
    // The realtime channel also delivers this message, but invalidating keeps
    // the sender correct even if their socket happens to be down.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.messages(claimId) }),
  });
}

// ---------------------------------------------------------------------------
// Matches, notifications, reputation, support
// ---------------------------------------------------------------------------

export function useMatches() {
  return useQuery({
    queryKey: keys.matches,
    queryFn: () => api.get<Match[]>("/api/matches"),
  });
}

export function useDismissMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.post(`/api/matches/${id}/dismiss`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.matches }),
  });
}

export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: keys.notifications,
    queryFn: () => api.get<NotificationFeed>("/api/notifications?limit=30"),
    enabled,
    // Pushed over the socket; this is only a safety net for a dropped connection.
    refetchInterval: 120_000,
  });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post("/api/notifications/read-all"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.notifications }),
  });
}

export function useLeaderboard() {
  return useQuery({
    queryKey: keys.leaderboard,
    queryFn: () => api.get<Leaderboard>("/api/leaderboard?limit=15"),
  });
}

export function useAskSupport() {
  return useMutation({
    mutationFn: (message: string) => api.post<SupportReply>("/api/support/ask", { message }),
  });
}

// ---------------------------------------------------------------------------
// Desk
// ---------------------------------------------------------------------------

export function useLogDeskItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<Item>("/api/desk/items", body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.items });
      queryClient.invalidateQueries({ queryKey: keys.activity });
      queryClient.invalidateQueries({ queryKey: keys.matches });
    },
  });
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export function useAdminStats() {
  return useQuery({ queryKey: keys.adminStats, queryFn: () => api.get<AdminStats>("/api/admin/stats") });
}

export function useAdminAnalytics() {
  return useQuery({
    queryKey: keys.adminAnalytics,
    queryFn: () => api.get<Analytics>("/api/admin/analytics"),
  });
}

export function useAdminItems(page: number, query: string) {
  return useQuery({
    queryKey: [...keys.adminItems, page, query],
    queryFn: () => api.get<Page<Item>>(`/api/admin/items${qs({ page, q: query, limit: 25 })}`),
    placeholderData: (previous) => previous,
  });
}

export function useAdminClaims(page: number, status: string) {
  return useQuery({
    queryKey: [...keys.adminClaims, page, status],
    queryFn: () => api.get<Page<Claim>>(`/api/admin/claims${qs({ page, status, limit: 25 })}`),
    placeholderData: (previous) => previous,
  });
}

export function useAdminDisputes() {
  return useQuery({
    queryKey: keys.adminDisputes,
    queryFn: () => api.get<Claim[]>("/api/admin/disputes"),
  });
}

export function useResolveDispute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: number; decision: "uphold" | "reject"; note: string }) =>
      api.post<Claim>(`/api/admin/claims/${id}/resolve`, { decision, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      queryClient.invalidateQueries({ queryKey: keys.activity });
    },
  });
}

export function useFlagClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, flagged }: { id: number; flagged: boolean }) =>
      api.post<Claim>(`/api/admin/claims/${id}/flag${qs({ flagged })}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}

export function useAdminAudit(page: number) {
  return useQuery({
    queryKey: [...keys.adminAudit, page],
    queryFn: () => api.get<Page<AuditEvent>>(`/api/admin/audit${qs({ page, limit: 50 })}`),
    placeholderData: (previous) => previous,
  });
}

export function useAdminMembers(page: number) {
  return useQuery({
    queryKey: [...keys.adminMembers, page],
    queryFn: () => api.get<Page<User>>(`/api/admin/members${qs({ page, limit: 25 })}`),
    placeholderData: (previous) => previous,
  });
}

export function useSetMemberRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: number; role: string }) =>
      api.post<User>(`/api/admin/members/${id}/role${qs({ role })}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.adminMembers }),
  });
}

export function useSuspendMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, suspended }: { id: number; suspended: boolean }) =>
      api.post<User>(`/api/admin/members/${id}/suspend${qs({ suspended })}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.adminMembers }),
  });
}

export function useArchiveItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, disposition, note }: { id: number; disposition: string; note?: string }) =>
      api.post(`/api/admin/items/${id}/archive${qs({ disposition, note })}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      queryClient.invalidateQueries({ queryKey: keys.items });
    },
  });
}
