import { AppState } from "react-native";
import { io, type Socket } from "socket.io-client";
import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";

/**
 * Single shared Socket.IO connection to the Pickars server (chat, ride status,
 * in-app calls).
 *
 * The server only accepts sockets with a valid customer JWT, sent in the
 * handshake (`auth`) and re-read on every (re)connect. The connection heals
 * itself: if the token can't be read yet (cold start, Keychain not ready,
 * signed out), the server refuses it, or the server drops it, we retry with
 * backoff — and immediately when the app returns to the foreground or the
 * user signs in. (A one-shot "connect only if a token exists at import time"
 * left calls permanently "unavailable" when the first read came back empty.)
 */
export const socket: Socket = io(BaseUrl, {
  autoConnect: false,
  transports: ["websocket", "polling"],
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 10000,
  auth: (cb) => {
    getAuthToken()
      .then((token) => cb(token ? { token } : {}))
      .catch(() => cb({}));
  },
});

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let attempts = 0;

const scheduleRetry = () => {
  if (retryTimer) return;
  const delay = Math.min(30000, 2000 * 2 ** Math.min(attempts, 4));
  attempts += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    ensureSocketConnected();
  }, delay);
};

/** Connects if signed in and not already connected/connecting. Safe to call any time. */
export async function ensureSocketConnected(): Promise<void> {
  if (socket.connected || (socket as any).active) return;
  const token = await getAuthToken().catch(() => null);
  if (!token) {
    scheduleRetry(); // not signed in yet / storage not ready — look again soon
    return;
  }
  socket.connect();
}

socket.on("connect", () => {
  attempts = 0;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
});

// Handshake refused (no/expired token) — socket.io won't retry by itself.
socket.on("connect_error", (err) => {
  if (err?.message === "UNAUTHORIZED") scheduleRetry();
});

// Server closed the connection (e.g. token expired) — reconnect with a fresh token.
socket.on("disconnect", (reason) => {
  if (reason === "io server disconnect") scheduleRetry();
});

AppState.addEventListener("change", (state) => {
  if (state === "active") {
    attempts = 0;
    ensureSocketConnected();
  }
});

/** Drop the current connection and reconnect with the current token (if any). */
export const reconnectSocket = () => {
  attempts = 0;
  socket.disconnect();
  ensureSocketConnected();
};

/** Resolves true once connected (or false after timeoutMs). */
export function waitForSocket(timeoutMs = 5000): Promise<boolean> {
  if (socket.connected) return Promise.resolve(true);
  ensureSocketConnected();
  return new Promise((resolve) => {
    const done = (v: boolean) => {
      clearTimeout(t);
      socket.off("connect", onConnect);
      resolve(v);
    };
    const onConnect = () => done(true);
    const t = setTimeout(() => done(socket.connected), timeoutMs);
    socket.on("connect", onConnect);
  });
}

ensureSocketConnected();

/** Server → client and client → server event names used by the app. */
export const SOCKET_EVENTS = {
  joinRide: "joinRide",
  rejoinRide: "rejoin_ride",
  cancelRide: "cancelRide",
  rideBooked: "rideBooked",
  joinRideChat: "join_group_ride_message",
  sendRideChatMessage: "send_message_ride_message",
  receiveRideChatMessage: "receive_message_ride_message",
} as const;
