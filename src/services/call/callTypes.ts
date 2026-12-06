export type CallRole = "customer" | "rider";

export interface CallParty {
  role: CallRole;
  id: string;
  name: string;
  avatar: string | null;
}

/** Call as sent by the server. */
export interface ServerCall {
  callId: string;
  rideId: string | null;
  /** Support call from a ticket (admin → complainant). */
  ticketId?: string | null;
  kind?: "ride" | "support";
  status: "ringing" | "active";
  caller: CallParty;
  callee: CallParty;
  startedAt: number;
  answeredAt: number | null;
}

export type CallPhase =
  | "idle"
  | "outgoing" // we are ringing them
  | "incoming" // they are ringing us
  | "connecting" // answered, media negotiating
  | "active" // audio flowing
  | "ended"; // brief end screen before closing

export type EndReason =
  | "hangup"
  | "rejected"
  | "canceled"
  | "no_answer"
  | "busy"
  | "disconnected"
  | "answered_elsewhere"
  | "ride_ended"
  | "ride_cancelled"
  | "connection_failed"
  | "mic_denied"
  | "peer_offline"
  | "unreachable"
  | "service_unavailable"
  | "not_allowed"
  | "error";

export interface CallState {
  phase: CallPhase;
  callId: string | null;
  rideId: string | null;
  /** Support call (admin → complainant). */
  ticketId?: string | null;
  kind?: "ride" | "support";
  peer: CallParty | null;
  isCaller: boolean;
  muted: boolean;
  speakerOn: boolean;
  connectedAt: number | null;
  endReason: EndReason | null;
  endMessage: string | null;
}

export const IDLE_CALL: CallState = {
  phase: "idle",
  callId: null,
  rideId: null,
  peer: null,
  isCaller: false,
  muted: false,
  speakerOn: false,
  connectedAt: null,
  endReason: null,
  endMessage: null,
};

export const END_MESSAGES: Record<EndReason, string> = {
  hangup: "Call ended",
  rejected: "Call declined",
  canceled: "Call cancelled",
  no_answer: "No answer",
  busy: "Busy on another call",
  disconnected: "Connection lost",
  answered_elsewhere: "Answered on another device",
  ride_ended: "Ride completed — call ended",
  ride_cancelled: "Ride cancelled — call ended",
  connection_failed: "Couldn't connect the call",
  mic_denied: "Microphone access is needed for calls",
  peer_offline: "They're offline at the moment",
  unreachable: "Couldn't reach them — their phone may be off",
  service_unavailable: "In-app calling unavailable — we couldn't reach the call service. Check your connection or call their phone number instead.",
  not_allowed: "You can't call from here",
  error: "Call failed",
};
