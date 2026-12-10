/** Identifiers shared with the server's push payloads (see PUSH_NOTIFICATIONS.md). */
export const CHANNELS = {
  default: "default",
  messages: "messages",
  incomingCalls: "incoming_calls",
  missedCalls: "missed_calls",
} as const;

export const CATEGORY_INCOMING_CALL = "incoming_call";
export const ACTION_ACCEPT_CALL = "ACCEPT_CALL";
export const ACTION_DECLINE_CALL = "DECLINE_CALL";

/** Bundled ringtone (assets/sounds/ringtone.wav, registered via the expo-notifications plugin). */
export const RINGTONE_SOUND = "ringtone.wav";

export const BACKGROUND_NOTIFICATION_TASK = "PICKARS_BACKGROUND_NOTIFICATIONS";

export type PushType = "incoming_call" | "call_ended" | "missed_call" | "ride_chat" | "ride_status" | "payment_status" | "wallet_bonus" | "voucher" | "support_reply" | "support_ticket";

export interface PushData {
  type?: PushType;
  callId?: string;
  rideId?: string;
  reason?: string;
  expiresAt?: number;
  /** Android ring only: ring length left when the server sent it (ms). Immune to device clock skew. */
  ringMs?: number;
  callerName?: string;
  callerAvatar?: string | null;
  messageUuid?: string | null;
  senderName?: string | null;
  senderAvatar?: string | null;
  senderPhone?: string | null;
  [key: string]: unknown;
}
