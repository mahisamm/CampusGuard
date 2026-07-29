/**
 * Live updates over STOMP.
 *
 * The previous build polled the message endpoint every three seconds for the
 * whole time a claim page was open: about twenty requests a minute per user for
 * a conversation that is usually idle, and still an average of 1.5 s of latency
 * on the messages that mattered. Notifications had no delivery mechanism at all,
 * so an accepted claim was invisible until the user happened to reload.
 *
 * Now the server pushes. Query invalidation is driven by those pushes, so screens
 * refresh themselves without any polling loop.
 */

import { Client, type IMessage } from "@stomp/stompjs";
import { useQueryClient } from "@tanstack/react-query";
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
import { keys } from "./queries";
import type { AppNotification, ClaimMessage } from "./types";

type ConnectionState = "connecting" | "live" | "offline";

interface RealtimeContextValue {
  state: ConnectionState;
  /** Subscribe to messages on one claim; returns an unsubscribe function. */
  subscribeToClaim: (claimId: number, onMessage: (message: ClaimMessage) => void) => () => void;
  /** The most recent notification, for the transient toast. */
  latest: AppNotification | null;
  clearLatest: () => void;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

function socketUrl(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  const base = configured ? new URL(configured) : new URL(window.location.origin);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname = "/ws";
  base.search = "";
  return base.toString();
}

export function RealtimeProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<ConnectionState>("connecting");
  const [latest, setLatest] = useState<AppNotification | null>(null);
  const clientRef = useRef<Client | null>(null);
  /** Claim listeners registered before the socket is up, replayed on connect. */
  const claimHandlers = useRef(new Map<number, Set<(m: ClaimMessage) => void>>());
  const subscriptions = useRef(new Map<number, { unsubscribe: () => void }>());

  useEffect(() => {
    if (!enabled) {
      setState("offline");
      return;
    }

    const client = new Client({
      brokerURL: socketUrl(),
      // The session cookie rides along with the handshake, so there is no token
      // to place in a CONNECT header — and none to leak if this were logged.
      reconnectDelay: 4000,
      heartbeatIncoming: 20000,
      heartbeatOutgoing: 20000,
      onConnect: () => {
        setState("live");

        client.subscribe("/user/queue/notifications", (frame: IMessage) => {
          const notification = JSON.parse(frame.body) as AppNotification;
          setLatest(notification);
          queryClient.invalidateQueries({ queryKey: keys.notifications });
          // A notification almost always means some other screen is now stale.
          queryClient.invalidateQueries({ queryKey: keys.activity });
          queryClient.invalidateQueries({ queryKey: keys.matches });
          queryClient.invalidateQueries({ queryKey: keys.items });
        });

        // Re-establish claim topics that were requested while disconnected.
        for (const claimId of claimHandlers.current.keys()) {
          openClaimTopic(client, claimId);
        }
      },
      onWebSocketClose: () => setState("offline"),
      onStompError: () => setState("offline"),
    });

    function openClaimTopic(activeClient: Client, claimId: number) {
      if (subscriptions.current.has(claimId)) return;
      const subscription = activeClient.subscribe(`/topic/claim.${claimId}`, (frame: IMessage) => {
        const envelope = JSON.parse(frame.body) as { event: string; payload: ClaimMessage };
        if (envelope.event !== "message") return;
        claimHandlers.current.get(claimId)?.forEach((handler) => handler(envelope.payload));
        queryClient.invalidateQueries({ queryKey: keys.messages(claimId) });
        queryClient.invalidateQueries({ queryKey: keys.claim(claimId) });
      });
      subscriptions.current.set(claimId, subscription);
    }

    (client as Client & { __openClaimTopic?: typeof openClaimTopic }).__openClaimTopic =
      openClaimTopic;

    clientRef.current = client;
    client.activate();

    return () => {
      subscriptions.current.forEach((subscription) => {
        try {
          subscription.unsubscribe();
        } catch {
          /* socket already closed */
        }
      });
      subscriptions.current.clear();
      void client.deactivate();
      clientRef.current = null;
    };
  }, [enabled, queryClient]);

  const subscribeToClaim = useCallback(
    (claimId: number, onMessage: (message: ClaimMessage) => void) => {
      let handlers = claimHandlers.current.get(claimId);
      if (!handlers) {
        handlers = new Set();
        claimHandlers.current.set(claimId, handlers);
      }
      handlers.add(onMessage);

      const client = clientRef.current;
      if (client?.connected) {
        (
          client as Client & { __openClaimTopic?: (c: Client, id: number) => void }
        ).__openClaimTopic?.(client, claimId);
      }

      return () => {
        handlers?.delete(onMessage);
        if (handlers && handlers.size === 0) {
          claimHandlers.current.delete(claimId);
          const subscription = subscriptions.current.get(claimId);
          if (subscription) {
            try {
              subscription.unsubscribe();
            } catch {
              /* socket already closed */
            }
            subscriptions.current.delete(claimId);
          }
        }
      };
    },
    [],
  );

  const value = useMemo<RealtimeContextValue>(
    () => ({ state, subscribeToClaim, latest, clearLatest: () => setLatest(null) }),
    [state, subscribeToClaim, latest],
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  const context = useContext(RealtimeContext);
  if (!context) {
    // Rendering outside the provider (tests, storybook) degrades to no-ops
    // rather than throwing, so a missing socket never blanks a page.
    return {
      state: "offline",
      subscribeToClaim: () => () => undefined,
      latest: null,
      clearLatest: () => undefined,
    };
  }
  return context;
}
