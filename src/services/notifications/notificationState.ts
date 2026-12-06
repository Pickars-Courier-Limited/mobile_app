/**
 * Small in-memory registry the notification layer consults to avoid
 * duplicate alerts:
 *  - activeChatRideId: the chat thread currently on screen
 *  - ringingCallId / activeCallId: the call the in-app call UI is showing
 *  - pendingCallAction: "Accept" tapped on a notification before the call
 *    reached the app over the socket (cold start)
 */
type CallAction = { callId: string; action: "accept"; at: number };

const PENDING_ACTION_TTL_MS = 60 * 1000;

let activeChatRideId: string | null = null;
let inAppCallId: string | null = null;
let pendingCallAction: CallAction | null = null;
const listeners = new Set<() => void>();

export const notificationState = {
  setActiveChat(rideId: string | null) {
    activeChatRideId = rideId;
  },
  isChatOpen(rideId?: string | null) {
    return !!rideId && activeChatRideId === String(rideId);
  },

  setInAppCall(callId: string | null) {
    inAppCallId = callId;
  },
  isCallShownInApp(callId?: string | null) {
    return !!callId && inAppCallId === callId;
  },

  setPendingAccept(callId: string) {
    pendingCallAction = { callId, action: "accept", at: Date.now() };
    listeners.forEach((l) => l());
  },
  /** Returns and clears a fresh pending "accept" for this call. */
  takePendingAccept(callId: string): boolean {
    const p = pendingCallAction;
    if (!p || p.callId !== callId || Date.now() - p.at > PENDING_ACTION_TTL_MS) return false;
    pendingCallAction = null;
    return true;
  },
  peekPendingAcceptCallId(): string | null {
    const p = pendingCallAction;
    return p && Date.now() - p.at <= PENDING_ACTION_TTL_MS ? p.callId : null;
  },
  onPendingActionChange(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
