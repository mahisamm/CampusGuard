import {
  ArrowLeft,
  Check,
  CheckCircle2,
  KeyRound,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { Avatar } from "@/components/clay/avatar";
import { ClaimStatusBadge } from "@/components/clay/badge";
import { Button } from "@/components/clay/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/clay/card";
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/clay/dialog";
import { Alert, ErrorPanel, LoadingPanel } from "@/components/clay/feedback";
import { CharacterCount, Field, Textarea } from "@/components/clay/field";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import {
  useAcceptClaim,
  useCancelClaim,
  useClaim,
  useClaimMessages,
  useDisputeClaim,
  useIssueHandoverCode,
  useRejectClaim,
  useSendMessage,
  useVerifyHandover,
} from "@/lib/queries";
import { useRealtime } from "@/lib/realtime";
import { useCelebration } from "@/lib/motion";
import type { User } from "@/lib/types";
import { cn, countdown, messageTime } from "@/lib/utils";

export default function ClaimPage({ user }: { user: User }) {
  const [, params] = useRoute("/claim/:id");
  const [, navigate] = useLocation();
  const claimId = Number(params?.id);
  const toast = useToast();

  const { data: claim, isPending, isError, refetch } = useClaim(claimId);
  const { data: messages } = useClaimMessages(claimId, Boolean(claim));
  const { subscribeToClaim } = useRealtime();

  const [handoverCode, setHandoverCode] = useState<string | null>(null);
  const [codeExpiry, setCodeExpiry] = useState<string | null>(null);

  // Live messages: subscribe for the lifetime of this page.
  useEffect(() => {
    if (!Number.isFinite(claimId)) return;
    return subscribeToClaim(claimId, () => undefined);
  }, [claimId, subscribeToClaim]);

  if (isPending) return <LoadingPanel label="Loading handover" />;
  if (isError || !claim) {
    return (
      <ErrorPanel
        title="Claim not found"
        message="This claim may have been closed, or it is not one of yours."
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/activity">
          <ArrowLeft aria-hidden="true" />
          Back to activity
        </Link>
      </Button>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {claim.itemTitle}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {claim.viewerRole === "reporter"
              ? `${claim.claimerName} says this is theirs`
              : `Your claim, with ${claim.reporterName}`}
          </p>
        </div>
        <ClaimStatusBadge status={claim.status} />
      </header>

      {claim.flagged && claim.status !== "disputed" && (
        <Alert tone="warning" title="Flagged for review">
          An administrator has marked this claim for a closer look.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_23rem]">
        <ChatPanel
          claimId={claimId}
          user={user}
          canChat={claim.canChat}
          statusHint={
            claim.status === "pending"
              ? `Messaging opens once ${claim.reporterName} accepts your claim.`
              : "This conversation is closed."
          }
          messages={messages ?? []}
          initialClaim={{ name: claim.claimerName, text: claim.message, at: claim.createdAt }}
        />

        <div className="space-y-5">
          <DecisionPanel claim={claim} claimId={claimId} toast={toast} />
          <HandoverPanel
            claim={claim}
            claimId={claimId}
            code={handoverCode}
            expiry={codeExpiry}
            onCodeIssued={(code, expiresAt) => {
              setHandoverCode(code);
              setCodeExpiry(expiresAt);
            }}
            toast={toast}
          />
          <DisputePanel claim={claim} claimId={claimId} toast={toast} navigate={navigate} />
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* Chat                                                                        */
/* ========================================================================== */

function ChatPanel({
  claimId,
  user,
  canChat,
  statusHint,
  messages,
  initialClaim,
}: {
  claimId: number;
  user: User;
  canChat: boolean;
  statusHint: string;
  messages: import("@/lib/types").ClaimMessage[];
  initialClaim: { name: string; text: string; at: string };
}) {
  const sendMessage = useSendMessage(claimId);
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Only auto-scroll when the user is already near the bottom, so reading
    // back through the conversation is not yanked away by an arriving message.
    const log = logRef.current;
    if (!log) return;
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 160;
    if (nearBottom) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText("");
    try {
      await sendMessage.mutateAsync(trimmed);
    } catch {
      // Only restore the failed draft if the box is still exactly as this
      // function left it — otherwise a message typed while the send was in
      // flight would be silently overwritten by the one that just failed.
      setText((current) => (current === "" ? trimmed : current));
    }
  }

  return (
    <Card elevation="lg" className="flex h-[32rem] flex-col overflow-hidden lg:h-[38rem]">
      <div className="flex items-center gap-2 border-b border-line/60 px-5 py-4">
        <h2 className="font-display text-lg font-bold text-ink">Conversation</h2>
        <span className="text-xs text-muted">Arrange when and where to meet</span>
      </div>

      {/*
        role="log" with aria-live="polite" so incoming messages are announced
        without stealing focus from the composer.
      */}
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Messages"
        className="flex-1 space-y-4 overflow-y-auto bg-sunken/40 p-4"
      >
        <div className="flex justify-start">
          <div className="max-w-[85%] rounded-clay rounded-tl-sm bg-surface p-4 shadow-clay-sm">
            <p className="mb-1.5 text-xs font-bold text-primary-strong">
              {initialClaim.name} · original claim
            </p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
              {initialClaim.text}
            </p>
            <time
              dateTime={initialClaim.at}
              className="mt-2 block text-[0.6875rem] text-subtle"
            >
              {messageTime(initialClaim.at)}
            </time>
          </div>
        </div>

        {messages.map((message) => {
          if (message.systemMessage) {
            return (
              <p
                key={message.id}
                className="mx-auto max-w-[90%] rounded-pill bg-primary-soft px-4 py-2 text-center text-xs font-semibold text-primary-strong"
              >
                {message.text}
              </p>
            );
          }

          const mine = message.senderId === user.id;
          return (
            <div
              key={message.id}
              className={cn("flex items-end gap-2", mine ? "justify-end" : "justify-start")}
            >
              {!mine && (
                <Avatar name={message.senderName} initials={message.senderInitials} size="sm" />
              )}
              <div
                className={cn(
                  "max-w-[80%] rounded-clay p-3.5 shadow-clay-sm",
                  mine
                    ? "rounded-br-sm bg-primary text-primary-fg"
                    : "rounded-bl-sm bg-surface text-ink",
                )}
              >
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.text}</p>
                <time
                  dateTime={message.createdAt}
                  className={cn(
                    "mt-1.5 block text-[0.6875rem]",
                    mine ? "text-primary-fg/75" : "text-subtle",
                  )}
                >
                  <span className="sr-only">
                    {mine ? "Sent by you" : `Sent by ${message.senderName}`} at{" "}
                  </span>
                  {messageTime(message.createdAt)}
                </time>
              </div>
            </div>
          );
        })}

        <div ref={endRef} />
      </div>

      {canChat ? (
        <form onSubmit={handleSend} className="flex gap-2 border-t border-line/60 p-3">
          <label htmlFor="message-input" className="sr-only">
            Write a message
          </label>
          <input
            id="message-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Meet by the library entrance at 3pm?"
            maxLength={2000}
            className="clay-well h-11 flex-1 border-2 border-transparent px-4 text-ink placeholder:text-subtle transition-colors focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!text.trim()}
            loading={sendMessage.isPending}
            aria-label="Send message"
          >
            <Send aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <p className="border-t border-line/60 p-4 text-center text-sm text-muted">{statusHint}</p>
      )}
    </Card>
  );
}

/* ========================================================================== */
/* Accept / decline / withdraw                                                 */
/* ========================================================================== */

function DecisionPanel({
  claim,
  claimId,
  toast,
}: {
  claim: import("@/lib/types").Claim;
  claimId: number;
  toast: ReturnType<typeof useToast>;
}) {
  const accept = useAcceptClaim();
  const reject = useRejectClaim();
  const cancel = useCancelClaim();
  const [confirmReject, setConfirmReject] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function run(
    action: { mutateAsync: (input: { id: number }) => Promise<unknown> },
    successMessage: string,
  ) {
    try {
      await action.mutateAsync({ id: claimId });
      toast.success(successMessage);
    } catch (error) {
      toast.error("That did not work", error instanceof ApiError ? error.message : undefined);
    }
  }

  if (!claim.canAccept && !claim.canReject && !claim.canCancel) return null;

  return (
    <>
      <Card className="p-6">
        <CardTitle className="mb-2 text-lg">
          {claim.canAccept ? "Do you recognise this description?" : "Your claim"}
        </CardTitle>

        {claim.canAccept ? (
          <>
            <p className="mb-5 text-balance-pretty text-sm leading-relaxed text-muted">
              Read what {claim.claimerName} wrote. If it matches details you did not publish, accept
              — you can still talk before handing anything over.
            </p>
            <div className="flex flex-col gap-2.5">
              <Button
                variant="success"
                block
                loading={accept.isPending}
                onClick={() => run(accept, `Accepted. You can now arrange the handover.`)}
              >
                <Check aria-hidden="true" />
                Accept claim
              </Button>
              <Button variant="ghost" block onClick={() => setConfirmReject(true)}>
                <X aria-hidden="true" />
                Decline
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">
              Got it back another way? Withdraw so the item returns to the feed.
            </p>
            <Button variant="ghost" block onClick={() => setConfirmCancel(true)}>
              Withdraw my claim
            </Button>
          </>
        )}
      </Card>

      <ConfirmDialog
        open={confirmReject}
        onOpenChange={setConfirmReject}
        title="Decline this claim?"
        description={`${claim.claimerName} will be told their description did not match. The item goes back on the feed for others to claim.`}
        confirmLabel="Decline claim"
        destructive
        loading={reject.isPending}
        onConfirm={() => {
          setConfirmReject(false);
          void run(reject, "Claim declined. The item is available again.");
        }}
      />

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Withdraw your claim?"
        description="The item goes back on the feed and somebody else can claim it. You can claim again later if you need to."
        confirmLabel="Withdraw claim"
        destructive
        loading={cancel.isPending}
        onConfirm={() => {
          setConfirmCancel(false);
          void run(cancel, "Claim withdrawn.");
        }}
      />
    </>
  );
}

/* ========================================================================== */
/* Handover                                                                    */
/* ========================================================================== */

function HandoverPanel({
  claim,
  claimId,
  code,
  expiry,
  onCodeIssued,
  toast,
}: {
  claim: import("@/lib/types").Claim;
  claimId: number;
  code: string | null;
  expiry: string | null;
  onCodeIssued: (code: string | null, expiresAt: string) => void;
  toast: ReturnType<typeof useToast>;
}) {
  const issueCode = useIssueHandoverCode();
  const verify = useVerifyHandover();
  const celebrate = useCelebration();
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);

  const liveExpiry = expiry ?? claim.codeExpiresAt;

  // Seeded synchronously, not from null: an already-issued, still-valid code
  // would otherwise read as "expired" for the one render before the effect
  // below runs and corrects it.
  const [remaining, setRemaining] = useState<string | null>(() =>
    liveExpiry ? countdown(liveExpiry) : null,
  );

  // Tick the countdown so a stale code is visibly stale rather than silently wrong.
  useEffect(() => {
    if (!liveExpiry) {
      setRemaining(null);
      return;
    }
    const update = () => setRemaining(countdown(liveExpiry));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [liveExpiry]);

  if (claim.status === "verified") {
    return (
      <Card className="p-6 text-center">
        <div className="mx-auto mb-4 grid size-16 place-items-center rounded-pill bg-success-soft">
          <CheckCircle2 className="size-8 text-success" aria-hidden="true" />
        </div>
        <h2 className="mb-1 font-display text-xl font-bold text-ink">Handover complete</h2>
        <p className="text-balance-pretty text-sm text-muted">
          Verified{claim.verifiedAt ? ` on ${messageTime(claim.verifiedAt)}` : ""}. This item is
          recorded as returned.
        </p>
      </Card>
    );
  }

  if (claim.status === "rejected" || claim.status === "cancelled") return null;

  if (claim.status === "pending") {
    return (
      <Card className="p-6">
        <CardTitle className="mb-2 text-lg">What happens next</CardTitle>
        <ol className="space-y-3 text-sm text-muted">
          {[
            `${claim.reporterName} reviews the description`,
            "You agree a time and place in the conversation",
            "A one-time code confirms the handover in person",
          ].map((step, index) => (
            <li key={step} className="flex gap-3">
              <span className="grid size-6 shrink-0 place-items-center rounded-pill bg-sunken text-xs font-bold text-ink">
                {index + 1}
              </span>
              <span className="text-balance-pretty">{step}</span>
            </li>
          ))}
        </ol>
      </Card>
    );
  }

  async function handleIssue() {
    try {
      const result = (await issueCode.mutateAsync({ id: claimId })) as unknown as
        import("@/lib/types").HandoverCode;
      onCodeIssued(result.code, result.expiresAt);
      toast.success(
        result.code ? "Your code is ready" : "Code sent",
        result.message,
      );
    } catch (caught) {
      toast.error(
        "Could not start the handover",
        caught instanceof ApiError ? caught.message : undefined,
      );
    }
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await verify.mutateAsync({ id: claimId, body: { code: digits } });
      toast.success("Handover verified", "This item is now recorded as returned.");
      // The one moment in the product worth marking. The toast still states the
      // outcome, so the burst adds nothing a reader could miss.
      celebrate();
      setDigits("");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That did not work.");
      setDigits("");
    }
  }

  const expired = liveExpiry !== null && remaining === null;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex items-center gap-2 bg-primary-soft/50 pb-4">
        <KeyRound className="size-5 text-primary-strong" aria-hidden="true" />
        <CardTitle className="text-lg">Secure handover</CardTitle>
      </CardHeader>

      <CardBody className="space-y-4 pt-4">
        {/*
          Who does what is stated explicitly by name. The code belongs to the
          owner and is entered by whoever is holding the item — which of the two
          parties that is depends on whether the report was lost or found, so
          telling people "the other party" would be genuinely ambiguous.
        */}
        <p className="rounded-clay-sm bg-sunken p-3 text-sm leading-relaxed text-muted">
          <strong className="text-ink">{claim.ownerName}</strong> receives the code.{" "}
          <strong className="text-ink">{claim.holderName}</strong>, who is holding the item, enters
          it when you meet.
        </p>

        {/* --- owner's view of a live code ------------------------------- */}
        {claim.viewerIsOwner && code && !expired && (
          <div className="rounded-clay bg-surface p-5 text-center shadow-clay-sm">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
              Show this to {claim.holderName}
            </p>
            <p className="font-mono text-4xl font-bold tracking-[0.3em] text-primary-strong">
              <span className="sr-only">Your handover code is </span>
              {code}
            </p>
            {remaining && (
              <p className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-muted">
                <Timer className="size-4" aria-hidden="true" />
                Expires in {remaining}
              </p>
            )}
          </div>
        )}

        {claim.viewerIsOwner && claim.hasLiveCode && !code && (
          <Alert tone="info">
            A code is already active for this handover. Codes are stored hashed and cannot be looked
            up again — issue a fresh one below when you are together.
          </Alert>
        )}

        {expired && (
          <Alert tone="warning">That code has expired. Issue a new one when you are together.</Alert>
        )}

        {/* --- holder enters the code ------------------------------------ */}
        {claim.canVerifyCode && (
          <form onSubmit={handleVerify} className="space-y-3">
            {error && <Alert tone="danger">{error}</Alert>}

            <Field label={`Code from ${claim.ownerName}`} required>
              <input
                value={digits}
                onChange={(event) => setDigits(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                aria-describedby="attempts-remaining"
                className="clay-well h-14 w-full border-2 border-transparent text-center font-mono text-2xl font-bold tracking-[0.4em] text-ink transition-colors focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
              />
            </Field>

            <p id="attempts-remaining" className="text-center text-xs text-muted">
              {claim.codeAttemptsRemaining} attempt
              {claim.codeAttemptsRemaining === 1 ? "" : "s"} remaining before this claim is referred
              to administrators.
            </p>

            <Button
              type="submit"
              block
              size="lg"
              loading={verify.isPending}
              loadingLabel="Checking the code"
              disabled={digits.length !== 6}
            >
              <CheckCircle2 aria-hidden="true" />
              Complete handover
            </Button>
          </form>
        )}

        {/* --- waiting for the owner ------------------------------------- */}
        {claim.viewerIsHolder && !claim.canVerifyCode && claim.status === "awaiting_handover" && (
          <Alert tone="info">
            Ask {claim.ownerName} to read you their 6-digit code when you meet.
          </Alert>
        )}

        {claim.canIssueCode && (
          <Button
            variant={claim.status === "accepted" ? "primary" : "secondary"}
            block
            loading={issueCode.isPending}
            onClick={handleIssue}
          >
            <Sparkles aria-hidden="true" />
            {claim.status === "accepted" ? "Start the handover" : "Issue a new code"}
          </Button>
        )}
      </CardBody>
    </Card>
  );
}

/* ========================================================================== */
/* Dispute                                                                     */
/* ========================================================================== */

function DisputePanel({
  claim,
  claimId,
  toast,
  navigate,
}: {
  claim: import("@/lib/types").Claim;
  claimId: number;
  toast: ReturnType<typeof useToast>;
  navigate: (to: string) => void;
}) {
  const dispute = useDisputeClaim();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (claim.status === "disputed") {
    return (
      <Card className="p-6">
        <div className="mb-3 flex items-center gap-2">
          <Scale className="size-5 text-danger" aria-hidden="true" />
          <CardTitle className="text-lg">Under review</CardTitle>
        </div>
        <p className="mb-3 text-balance-pretty text-sm leading-relaxed text-muted">
          Administrators have everything they need: both descriptions, the full conversation, and a
          timestamped record of every action. Nothing can be handed over until they decide.
        </p>
        {claim.disputeReason && (
          <p className="rounded-clay-sm bg-sunken p-3 text-sm italic text-ink">
            “{claim.disputeReason}”
          </p>
        )}
        {claim.resolutionNote && (
          <Alert tone="info" title="Decision" className="mt-3">
            {claim.resolutionNote}
          </Alert>
        )}
      </Card>
    );
  }

  if (!claim.canDispute) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await dispute.mutateAsync({ id: claimId, body: { reason: reason.trim() } });
      setOpen(false);
      toast.success("Referred to administrators", "They will be in touch with both of you.");
      navigate("/activity");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That did not work.");
    }
  }

  return (
    <>
      <Button variant="ghost" block onClick={() => setOpen(true)}>
        <ShieldAlert aria-hidden="true" />
        Something is wrong here
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refer this to administrators</DialogTitle>
            <DialogDescription>
              Use this if you believe the claim is not genuine, or something has gone wrong. The
              claim freezes immediately — no code can be issued or used — and campus administrators
              review both sides.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submit} className="space-y-4">
            {error && <Alert tone="danger">{error}</Alert>}

            <Field label="What has gone wrong?" required>
              <Textarea
                autoFocus
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="They could not describe what was inside, and became insistent when I asked…"
                rows={5}
                maxLength={1000}
                required
              />
            </Field>
            <CharacterCount value={reason} min={20} max={1000} />

            <Alert tone="warning">
              If you are holding the item, keep it — or hand it to the lost-and-found desk. Do not
              give it to the person claiming it.
            </Alert>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                loading={dispute.isPending}
                disabled={reason.trim().length < 20}
              >
                Refer to administrators
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
