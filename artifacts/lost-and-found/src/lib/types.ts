/**
 * Wire types.
 *
 * These mirror the backend DTO records one-for-one. They are hand-written rather
 * than generated because the generated client this replaces was a 49 kB artefact
 * that silently drifted out of sync with the API it described — several fields it
 * exported no longer existed, and two endpoints the UI depended on were absent
 * from it entirely.
 */

export type ItemType = "lost" | "found";

export type ItemStatus =
  | "active"
  | "claimed"
  | "returned"
  | "aging"
  | "unclaimed"
  | "archived";

export type ClaimStatus =
  | "pending"
  | "accepted"
  | "awaiting_handover"
  | "verified"
  | "rejected"
  | "cancelled"
  | "disputed";

export interface User {
  id: number;
  name: string;
  email: string;
  role: "student" | "faculty" | "staff" | "admin";
  isAdmin: boolean;
  isStaff: boolean;
  department: string | null;
  trustScore: number;
  initials: string;
  mfaEnabled: boolean;
  organizationId: number | null;
  organizationName: string | null;
  deskLocation: string | null;
  createdAt: string;
}

export interface AuthResponse {
  user: User | null;
  message: string;
  requiresOtp: boolean;
  /** Present only when the server is in console mail mode (local development). */
  devOtp: string | null;
}

export interface OrganizationLookup {
  recognised: boolean;
  organizationName: string | null;
  message: string;
}

/**
 * A seeded account offered as one-tap sign-in.
 *
 * The server returns an empty list on any deployment without the demo seed, so
 * the sign-in screen simply has no such section in production.
 */
export interface DemoAccount {
  name: string;
  email: string;
  password: string;
  role: string;
  description: string;
}

export interface Item {
  id: number;
  type: ItemType;
  title: string;
  description: string;
  category: string;
  location: string;
  zoneId: number | null;
  zoneLabel: string | null;
  building: string | null;
  /** A reference to /api/attachments/{id} — never an inlined data URI. */
  imageUrl: string | null;
  status: ItemStatus;
  reportedBy: number;
  reporterName: string;
  reporterInitials: string;
  reporterEmail: string | null;
  reporterTrustScore: number;
  tagCode: string | null;
  loggedAtDesk: boolean;
  occurredAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  claimCount: number;
}

export interface Claim {
  id: number;
  itemId: number;
  itemTitle: string;
  itemType: ItemType;
  itemImageUrl: string | null;
  itemStatus: ItemStatus;

  claimerId: number;
  claimerName: string;
  claimerInitials: string;
  claimerEmail: string | null;
  claimerTrustScore: number;

  reporterId: number;
  reporterName: string;
  reporterInitials: string;
  reporterEmail: string | null;

  status: ClaimStatus;
  statusLabel: string;
  message: string;
  flagged: boolean;
  disputeReason: string | null;
  resolutionNote: string | null;

  hasLiveCode: boolean;
  codeExpiresAt: string | null;
  codeAttemptsRemaining: number;

  viewerRole: "reporter" | "claimant" | "admin";
  /** The viewer is the person the item belongs to; they receive the code. */
  viewerIsOwner: boolean;
  /** The viewer is holding the item; they enter the code. */
  viewerIsHolder: boolean;
  ownerName: string;
  holderName: string;

  canAccept: boolean;
  canReject: boolean;
  canCancel: boolean;
  canIssueCode: boolean;
  canVerifyCode: boolean;
  canChat: boolean;
  canDispute: boolean;

  createdAt: string;
  verifiedAt: string | null;
  closedAt: string | null;
}

export interface ClaimMessage {
  id: number;
  claimId: number;
  senderId: number;
  senderName: string;
  senderInitials: string;
  text: string;
  systemMessage: boolean;
  createdAt: string;
}

export interface HandoverCode {
  /** Null unless the caller is the owner of the item. */
  code: string | null;
  expiresAt: string;
  message: string;
}

export interface MyActivity {
  reportedItems: Item[];
  claimsIMade: Claim[];
  claimsOnMyItems: Claim[];
}

export interface Zone {
  id: number;
  building: string;
  name: string;
  label: string;
  isDesk: boolean;
}

export interface Match {
  id: number;
  score: number;
  confidence: "very likely" | "likely" | "possible" | "weak";
  reasons: string[];
  yourItem: Item;
  otherItem: Item;
  createdAt: string;
}

export type NotificationType =
  | "claim_received"
  | "claim_accepted"
  | "claim_rejected"
  | "otp_issued"
  | "handover_complete"
  | "message_received"
  | "match_found"
  | "item_aging"
  | "dispute_opened"
  | "dispute_resolved"
  | "trust_earned";

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  linkUrl: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationFeed {
  items: AppNotification[];
  unreadCount: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
}

export interface CountEntry {
  label: string;
  count: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  initials: string;
  department: string;
  trustScore: number;
  isYou: boolean;
}

export interface Leaderboard {
  topMembers: LeaderboardEntry[];
  byDepartment: CountEntry[];
  you: LeaderboardEntry;
}

export interface AdminStats {
  totalItems: number;
  lostItems: number;
  foundItems: number;
  returnedItems: number;
  activeItems: number;
  pendingClaims: number;
  disputedClaims: number;
  flaggedClaims: number;
  unclaimedItems: number;
  totalUsers: number;
  returnRate: number;
  medianHoursToReturn: number | null;
}

export interface TrendPoint {
  date: string;
  lost: number;
  found: number;
  returned: number;
}

export interface Analytics {
  lossesByBuilding: CountEntry[];
  itemsByCategory: CountEntry[];
  itemsByStatus: CountEntry[];
  reportsOverTime: TrendPoint[];
  medianHoursToReturn: number | null;
  returnRate: number;
  insights: string[];
}

export interface AuditEvent {
  id: number;
  action: string;
  actorEmail: string | null;
  entityType: string | null;
  entityId: number | null;
  detail: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface SupportAction {
  label: string;
  href: string;
}

export interface SupportReply {
  reply: string;
  actions: SupportAction[];
}

export interface UploadResult {
  attachmentId: number;
  url: string;
  sizeBytes: number;
  contentType: string;
}
