import { safeId, safeToken, safeText, safeHttpsUrl, safePhone } from "@/services/security/safeParams";
/**
 * Turns notification taps into navigation, reliably across app states:
 *  - foreground / background: addNotificationResponseReceivedListener
 *  - cold start (killed):     getLastNotificationResponseAsync on mount
 *
 * Guarantees:
 *  - each response is handled once (in-memory id set + the OS "last response"
 *    is cleared after handling, so a JS reload can't replay it)
 *  - nothing navigates until `ready` (auth restored, navigator mounted);
 *    until then only the most recent intent is kept
 *  - Accept / Decline buttons work without opening a screen
 */
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { ACTION_ACCEPT_CALL, ACTION_DECLINE_CALL, type PushData } from "./constants";
import { extractPushData } from "./payload";
import { notificationState } from "./notificationState";
import { dismissCallNotifications, dismissExpiredCallNotifications } from "./dismiss";
import { declineCallViaApi } from "./declineCall";
import { notificationAppConfig } from "./appConfig";

export type DeepLinkIntent =
  | {
      kind: "chat";
      rideId: string;
      messageUuid?: string | null;
      senderName?: string | null;
      senderAvatar?: string | null;
      senderPhone?: string | null;
    }
  | { kind: "call"; callId: string; rideId?: string } // ringing / active → call UI shows itself
  | { kind: "missed_call"; rideId: string; callId?: string }
  // Ride status / payment pushes (rideAccepted, rideStarted, rideCompleted,
  // rideCancelled, paymentSuccessful, paymentFailed) → open that ride.
  | { kind: "ride"; rideId: string; status?: string }
  // Pickars Coins bonus → wallet; voucher → wallet (code is in the push text/email).
  | { kind: "wallet" }
  | { kind: "support"; ticketId: string; admin: boolean };

const responseId = (r: Notifications.NotificationResponse) =>
  `${r.notification.request.identifier}:${r.actionIdentifier}`;

const fetchCallStatus = async (callId: string): Promise<"ringing" | "active" | "ended" | "unknown"> => {
  try {
    const token = await notificationAppConfig.getToken();
    if (!token) return "unknown";
    const res = await fetch(
      `${notificationAppConfig.baseUrl()}/api/v1/calls/${encodeURIComponent(callId)}`,
      { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }
    );
    const body = await res.json().catch(() => ({}));
    return res.ok && body?.status ? body.status : "unknown";
  } catch {
    return "unknown";
  }
};

/**
 * Side effects that must happen immediately (even before navigation is
 * ready), returning the navigation intent, if any.
 */
const toIntent = async (response: Notifications.NotificationResponse): Promise<DeepLinkIntent | null> => {
  // Push payloads are untrusted input: validate ids, names, phones and URLs.
  const raw: PushData = extractPushData(response.notification);
  const data: PushData = {
    ...raw,
    rideId: safeId(raw.rideId) ?? undefined,
    callId: safeToken(raw.callId) ?? undefined,
    messageUuid: safeToken(raw.messageUuid) ?? undefined,
    senderName: safeText(raw.senderName, 60) ?? undefined,
    senderAvatar: safeHttpsUrl(raw.senderAvatar) ?? undefined,
    senderPhone: safePhone(raw.senderPhone) ?? undefined,
    status: safeText(raw.status, 40) ?? undefined,
  } as PushData;
  const action = response.actionIdentifier;

  switch (data.type) {
    case "ride_chat":
      return data.rideId
        ? {
            kind: "chat",
            rideId: String(data.rideId),
            messageUuid: data.messageUuid ?? null,
            senderName: data.senderName ?? null,
            senderAvatar: data.senderAvatar ?? null,
            senderPhone: data.senderPhone ?? null,
          }
        : null;

    case "incoming_call": {
      if (!data.callId) return null;
      await dismissCallNotifications(data.callId);
      if (action === ACTION_DECLINE_CALL) {
        await declineCallViaApi(data.callId);
        return null;
      }
      if (action === ACTION_ACCEPT_CALL) notificationState.setPendingAccept(data.callId);
      // Ring window passed → it's a missed call now.
      const expired = typeof data.expiresAt === "number" && data.expiresAt < Date.now();
      return expired && data.rideId
        ? { kind: "missed_call", rideId: String(data.rideId), callId: data.callId }
        : { kind: "call", callId: data.callId, rideId: data.rideId };
    }

    case "missed_call":
      return data.rideId ? { kind: "missed_call", rideId: String(data.rideId), callId: data.callId } : null;

    case "ride_status":
    case "payment_status":
      return data.rideId ? { kind: "ride", rideId: String(data.rideId), status: data.status ? String(data.status) : undefined } : null;

    case "wallet_bonus":
    case "voucher":
      return { kind: "wallet" };

    // Support: a reply to MY ticket, or (support admins) a new ticket/message.
    case "support_reply":
    case "support_ticket": {
      const ticketId = safeId((raw as any).ticketId);
      return ticketId ? { kind: "support", ticketId, admin: data.type === "support_ticket" } : null;
    }

    default:
      return null;
  }
};

interface Options {
  /** True once auth is restored, the user is signed in and navigation is mounted. */
  ready: boolean;
  /** Performs the navigation for an intent. */
  navigate: (intent: DeepLinkIntent) => void;
}

export function useNotificationDeepLinks({ ready, navigate }: Options) {
  const handled = useRef(new Set<string>());
  const pending = useRef<DeepLinkIntent | null>(null);
  const readyRef = useRef(ready);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const flush = async () => {
    if (!readyRef.current || !pending.current) return;
    const intent = pending.current;
    pending.current = null;

    // A ringing-call tap whose call already ended (caller hung up while the
    // app was killed) becomes a missed-call navigation.
    if (intent.kind === "call") {
      const status = await fetchCallStatus(intent.callId);
      if (status === "ended" && intent.rideId) {
        navigateRef.current({ kind: "missed_call", rideId: intent.rideId, callId: intent.callId });
      }
      // ringing / active: the call screen appears by itself once the socket
      // registers (the server re-delivers the ringing call to this device).
      return;
    }
    navigateRef.current(intent);
  };

  const receive = async (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const id = responseId(response);
    if (handled.current.has(id)) return;
    handled.current.add(id);
    Notifications.clearLastNotificationResponseAsync().catch(() => undefined);

    const intent = await toIntent(response);
    if (!intent) return;
    pending.current = intent; // latest tap wins
    flush();
  };

  // Listen from the very first render (cold start included).
  useEffect(() => {
    Notifications.getLastNotificationResponseAsync().then(receive).catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(receive);
    return () => sub.remove();
  }, []);

  // Navigate as soon as the app becomes ready.
  useEffect(() => {
    readyRef.current = ready;
    if (ready) flush();
  }, [ready]);

  // Clear call notifications that outlived their ring window.
  useEffect(() => {
    dismissExpiredCallNotifications();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") dismissExpiredCallNotifications();
    });
    return () => sub.remove();
  }, []);
}
