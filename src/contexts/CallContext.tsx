/**
 * In-app audio calling (ride-scoped).
 *
 * Signalling runs over the shared Socket.IO connection (`call:*` events),
 * audio is peer-to-peer WebRTC. This provider owns the whole lifecycle:
 * register → start / incoming → accept / reject / cancel → active → end,
 * plus ringtones, mute, speaker, timeouts and cleanup on disconnect.
 * It renders <CallScreen/> on top of the app whenever a call exists.
 */
import { CallPill } from "@/components/call/CallPill";
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";
import type { Socket } from "socket.io-client";
import { callAudio } from "@/services/call/callAudio";
import { CallPeer, ensureMicPermission, type Signal } from "@/services/call/callPeer";
import {
  END_MESSAGES,
  IDLE_CALL,
  type CallParty,
  type CallRole,
  type CallState,
  type EndReason,
  type ServerCall,
} from "@/services/call/callTypes";
import { CallScreen } from "@/components/call/CallScreen";
import { showCallUnavailable } from "@/services/calls/callFallback";
import { notificationState } from "@/services/notifications/notificationState";
import { dismissCallNotifications } from "@/services/notifications/dismiss";
import {
  endNativeCall,
  finishNativeCall,
  markNativeCallActive,
  markOutgoingConnected,
  onNativeEndRequest,
  onNativeMute,
  setNativeMuted,
  showAndroidIncomingCall,
  startNativeOutgoingCall,
  waitForCallKitRinging,
} from "@/services/calls/nativeCallUI";
import { setAndroidCallLockScreen } from "@/services/calls/androidCallSupport";

const END_SCREEN_MS = 1800;
const CONNECT_TIMEOUT_MS = 30 * 1000;

type Ack = { ok: boolean; error?: string; message?: string; call?: ServerCall; peerOnline?: boolean };

export interface StartCallInput {
  /** Active-ride call (customer ↔ driver). */
  rideId?: string | null;
  /** Support-ticket call — support admins only (server enforces). */
  ticketId?: string | null;
  /** Shown while ringing, before the server replies. */
  peerName?: string;
  peerAvatar?: string | null;
  peerRole?: "customer" | "rider";
  /** Fallbacks offered if the call service can't be reached. */
  peerPhone?: string | null;
  onMessage?: (() => void) | null;
}

interface CallContextValue {
  call: CallState;
  /**
   * True when no call is in progress and the user is signed in. startCall()
   * itself waits for the call service (reconnecting if needed) and shows the
   * "In-app calling unavailable" fallback if it really can't be reached.
   */
  canStartCall: boolean;
  /** Socket connected AND registered for calls right now. */
  callServiceReady: boolean;
  /** Connects/registers if needed; resolves false if not ready within timeoutMs. */
  ensureCallReady: (timeoutMs?: number) => Promise<boolean>;
  startCall: (input: StartCallInput) => Promise<void>;
  accept: () => Promise<void>;
  reject: () => void;
  hangup: (source?: string) => void;
  toggleMute: () => void;
  toggleSpeaker: () => void;
  /** Call collapsed into the floating pill (audio keeps running). */
  minimized: boolean;
  minimizeCall: () => void;
  expandCall: () => void;
}

const CallContext = createContext<CallContextValue | null>(null);

export const useCall = () => {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used within a CallProvider");
  return ctx;
};

interface Props {
  socket: Socket;
  role: CallRole;
  /** Returns the current bearer token (null when logged out). */
  getToken: () => Promise<string | null>;
  /** Re-registers when this changes (e.g. after login/logout). */
  sessionKey?: string | null;
  /** Kicks the shared socket to (re)connect (self-healing client). */
  ensureConnected?: () => void | Promise<void>;
  children: ReactNode;
}

/** Server/transport failures that mean "the call service couldn't be reached". */
const SERVICE_ERRORS = new Set(["OFFLINE", "TIMEOUT", "NO_ACK", "NOT_REGISTERED", "UNAUTHORIZED", "TOKEN_EXPIRED", "RATE_LIMITED"]);

const errorToReason = (code?: string): EndReason => {
  if (code === "BUSY") return "busy";
  if (code === "PEER_OFFLINE") return "peer_offline";
  if (code === "RIDE_INACTIVE") return "ride_ended";
  if (code === "FORBIDDEN" || code === "NOT_ALLOWED" || code === "TICKET_NOT_FOUND") return "not_allowed";
  if (code && SERVICE_ERRORS.has(code)) return "service_unavailable";
  return "error";
};

export function CallProvider({ socket, role, getToken, sessionKey, ensureConnected, children }: Props) {
  const [call, setCall] = useState<CallState>(IDLE_CALL);
  const [registered, setRegisteredState] = useState(false);
  const registeredRef = useRef(false);
  const setRegistered = useCallback((v: boolean) => {
    registeredRef.current = v;
    setRegisteredState(v);
  }, []);
  const registerRef = useRef<(() => Promise<void>) | null>(null);

  const callRef = useRef<CallState>(IDLE_CALL);
  const peerRef = useRef<CallPeer | null>(null);
  const earlySignals = useRef<Signal[]>([]);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * callRef is the source of truth and is updated synchronously, so event
   * handlers and awaited callbacks always see the latest phase; React state
   * mirrors it for rendering.
   */
  const update = useCallback((patch: Partial<CallState> | ((s: CallState) => CallState)) => {
    const prev = callRef.current;
    const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
    callRef.current = next;
    // Lets the notification layer suppress OS alerts for the call on screen.
    notificationState.setInAppCall(next.phase === "idle" || next.phase === "ended" ? null : next.callId);
    // Android: keep the call screen over the lock screen for the whole call,
    // also after the app has dismissed the ringing notification.
    if (Platform.OS === "android") setAndroidCallLockScreen(next.phase !== "idle" && next.phase !== "ended");
    setCall(next);
  }, []);

  const emitAck = useCallback(
    (event: string, payload: any): Promise<Ack> =>
      new Promise((resolve) => {
        if (!socket.connected) return resolve({ ok: false, error: "OFFLINE", message: "You're offline." });
        const timer = setTimeout(() => resolve({ ok: false, error: "TIMEOUT", message: "No response from server." }), 10000);
        socket.emit(event, payload, (res: Ack) => {
          clearTimeout(timer);
          resolve(res ?? { ok: false, error: "NO_ACK" });
        });
      }),
    [socket]
  );

  // ---------------------------------------------------------------- teardown

  const clearTimers = () => {
    if (endTimer.current) clearTimeout(endTimer.current);
    if (connectTimer.current) clearTimeout(connectTimer.current);
    endTimer.current = null;
    connectTimer.current = null;
  };

  const releaseMedia = useCallback(() => {
    peerRef.current?.close();
    peerRef.current = null;
    earlySignals.current = [];
    callAudio.stopAll();
  }, []);

  /** Ends the call locally and shows the end screen briefly. */
  const finishLocally = useCallback(
    (reason: EndReason, message?: string) => {
      const phase = callRef.current.phase;
      if (phase === "idle" || phase === "ended") return;
      console.log(`[Call] ${callRef.current.callId ?? "(no id)"} ended: ${reason}${message ? ` (${message})` : ""}`);
      clearTimers();
      releaseMedia();
      if (callRef.current.callId) {
        dismissCallNotifications(callRef.current.callId);
        finishNativeCall(callRef.current.callId);
      }
      if (reason === "answered_elsewhere") {
        update(IDLE_CALL);
        return;
      }
      update((s) => ({
        ...s,
        phase: "ended",
        endReason: reason,
        endMessage: message || END_MESSAGES[reason],
      }));
      endTimer.current = setTimeout(() => update(IDLE_CALL), END_SCREEN_MS);
    },
    [releaseMedia, update]
  );

  // ------------------------------------------------------------------ media

  const createPeer = useCallback(
    (callId: string) => {
      const peer = new CallPeer({
        onSignal: (data) => socket.emit("call:signal", { callId, data }),
        onConnected: () => {
          if (connectTimer.current) clearTimeout(connectTimer.current);
          update({ phase: "active", connectedAt: Date.now() });
          callAudio.startActive(callRef.current.speakerOn);
          console.log(`[Call] ${callId} connected (audio flowing)`);
          if (callRef.current.isCaller) markOutgoingConnected(callId);
        },
        onFailed: () => {
          socket.emit("call:end", { callId });
          finishLocally("connection_failed");
        },
      });
      connectTimer.current = setTimeout(() => {
        if (callRef.current.callId === callId && callRef.current.phase === "connecting") {
          socket.emit("call:end", { callId });
          finishLocally("connection_failed");
        }
      }, CONNECT_TIMEOUT_MS);
      return peer;
    },
    [finishLocally, socket, update]
  );

  /**
   * Attaches the microphone, then publishes the peer so queued/incoming
   * signals are only processed once our audio track is in place (otherwise
   * an answer could be created without audio). Returns false if the call
   * ended while the microphone was starting.
   */
  const preparePeer = async (peer: CallPeer, callId: string): Promise<boolean> => {
    await peer.startLocalAudio();
    const { callId: currentId, phase } = callRef.current;
    if (currentId !== callId || phase === "ended" || phase === "idle") {
      peer.close();
      return false;
    }
    peerRef.current = peer;
    flushEarlySignals(peer);
    return true;
  };

  const flushEarlySignals = (peer: CallPeer) => {
    const pending = earlySignals.current;
    earlySignals.current = [];
    pending.forEach((s) => peer.handleSignal(s));
  };

  /**
   * Makes sure the socket is connected and registered for calls. Kicks a
   * reconnect if needed and re-registers once connected. Resolves false only
   * if the call service really can't be reached within timeoutMs.
   */
  const ensureCallReady = useCallback(
    async (timeoutMs = 7000): Promise<boolean> => {
      if (registeredRef.current && socket.connected) return true;
      const deadline = Date.now() + timeoutMs;
      let lastRegister = 0;
      while (Date.now() < deadline) {
        if (!socket.connected) {
          await Promise.resolve(ensureConnected?.());
        } else if (!registeredRef.current && Date.now() - lastRegister > 2500) {
          lastRegister = Date.now();
          await registerRef.current?.();
        }
        if (registeredRef.current && socket.connected) return true;
        await new Promise((r) => setTimeout(r, 250));
      }
      return registeredRef.current && socket.connected;
    },
    [ensureConnected, socket]
  );

  // ---------------------------------------------------------------- actions

  const startCall = useCallback(
    async ({ rideId, ticketId, peerName, peerAvatar, peerRole, peerPhone, onMessage }: StartCallInput) => {
      if (callRef.current.phase !== "idle") return;
      clearTimers();
      const otherRole = peerRole ?? (role === "customer" ? "rider" : "customer");
      const fallback = () => showCallUnavailable({ phone: peerPhone, peerName, onMessage });

      if (!(await ensureMicPermission())) {
        update({ ...IDLE_CALL, phase: "ended", endReason: "mic_denied", endMessage: END_MESSAGES.mic_denied, peer: { role: otherRole, id: "", name: peerName || "", avatar: peerAvatar ?? null } });
        endTimer.current = setTimeout(() => update(IDLE_CALL), END_SCREEN_MS + 700);
        return;
      }

      update({
        ...IDLE_CALL,
        phase: "outgoing",
        rideId: rideId ?? null,
        ticketId: ticketId ?? null,
        kind: ticketId ? "support" : "ride",
        isCaller: true,
        peer: { role: otherRole, id: "", name: peerName || "", avatar: peerAvatar ?? null },
      });
      callAudio.startOutgoing();

      // A transient reconnect (app just woke up, network blip) must not look
      // like "calling unavailable": wait briefly for the call service first.
      if (!registeredRef.current) {
        const ready = await ensureCallReady(7000);
        if ((callRef.current.phase as string) !== "outgoing") return; // user hung up meanwhile
        if (!ready) {
          finishLocally("service_unavailable");
          fallback();
          return;
        }
      }

      console.log(`[Call] starting ${ticketId ? `support call ${ticketId}` : `call for ride ${rideId}`} (${Platform.OS})`);
      const payload = { rideId: rideId ?? undefined, ticketId: ticketId ?? undefined, platform: Platform.OS };
      let res = await emitAck("call:start", payload);
      if (!res.ok && res.error === "NOT_REGISTERED") {
        // Server restarted / lost our registration: register again and retry once.
        await registerRef.current?.();
        if (registeredRef.current && (callRef.current.phase as string) === "outgoing") res = await emitAck("call:start", payload);
      }
      if (!res.ok) console.warn(`[Call] call:start refused: ${res.error} ${res.message ?? ""}`);
      const phaseNow: string = callRef.current.phase;
      if (phaseNow !== "outgoing") return; // user hung up meanwhile
      if (!res.ok || !res.call) {
        const reason = errorToReason(res.error);
        // Offline peer / ended ride / not allowed keep the server's specific message.
        finishLocally(reason, reason === "busy" || reason === "service_unavailable" ? undefined : res.message);
        if (reason === "service_unavailable") fallback();
        else if (res.error === "CALLS_DISABLED") {
          showCallUnavailable({ phone: peerPhone, peerName, onMessage, title: "In-app calls are off", message: "In-app calling is switched off right now. You can call their phone number instead." });
        }
        return;
      }
      const { callee } = res.call;
      console.log(`[Call] outgoing ${res.call.callId} ringing → ${callee.role} ${callee.name}`);
      update((s) => ({
        ...s,
        callId: res.call!.callId,
        peer: { ...callee, name: callee.name || s.peer?.name || "", avatar: callee.avatar ?? s.peer?.avatar ?? null },
      }));
      // iOS: register with CallKit so it behaves like a native outgoing call.
      startNativeOutgoingCall(res.call.callId, callee.name || peerName || "Pickars");
    },
    [emitAck, ensureCallReady, finishLocally, role, update]
  );

  const accept = useCallback(async () => {
    const { callId, phase } = callRef.current;
    if (!callId || phase !== "incoming") return;
    console.log(`[Call] accepting ${callId}`);
    callAudio.stopRinging();
    endNativeCall(callId, "answered"); // keeps CallKit / Telecom call if answered there
    markNativeCallActive(callId);

    if (!(await ensureMicPermission())) {
      socket.emit("call:reject", { callId });
      finishLocally("mic_denied");
      return;
    }

    const res = await emitAck("call:accept", { callId });
    if (!res.ok) {
      finishLocally("error", res.message || "This call is no longer available");
      return;
    }
    update({ phase: "connecting" });
    callAudio.startActive(callRef.current.speakerOn);
    const peer = createPeer(callId);
    try {
      await preparePeer(peer, callId);
    } catch (err) {
      peer.close();
      console.warn("[call] microphone failed:", err);
      socket.emit("call:end", { callId });
      finishLocally("mic_denied");
    }
  }, [createPeer, emitAck, finishLocally, socket, update]);

  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(
    () =>
      notificationState.onPendingActionChange(() => {
        const { callId, phase } = callRef.current;
        if (phase === "incoming" && callId && notificationState.takePendingAccept(callId)) {
          acceptRef.current();
        }
      }),
    []
  );

  const reject = useCallback(() => {
    const { callId, phase } = callRef.current;
    if (!callId || phase !== "incoming") return;
    socket.emit("call:reject", { callId });
    finishLocally("rejected");
  }, [finishLocally, socket]);

  const hangup = useCallback((source: string = "user") => {
    const { callId, phase } = callRef.current;
    if (phase === "idle" || phase === "ended") return;
    console.log(`[Call] hangup ${callId ?? ""} (phase=${phase}) requested by: ${source}`);
    if (phase === "incoming") return reject();
    if (callId) socket.emit(phase === "outgoing" ? "call:cancel" : "call:end", { callId });
    finishLocally(phase === "outgoing" ? "canceled" : "hangup");
  }, [finishLocally, reject, socket]);

  const hangupRef = useRef(hangup);
  hangupRef.current = hangup;

  // CallKit's red button → reject / hang up the in-app call.
  useEffect(
    () =>
      onNativeEndRequest((callId) => {
        const { callId: current, phase } = callRef.current;
        if (callId !== current || phase === "idle" || phase === "ended") return false;
        hangupRef.current("CallKit end button");
        return true;
      }),
    []
  );

  // App opened while a call rings natively → in-app screen rings instead.
  // (Android only: on iOS CallKit keeps ringing, every call rings through VoIP.)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      const { callId, phase } = callRef.current;
      if (state !== "active" || phase !== "incoming" || !callId) return;
      if (Platform.OS === "ios") return;
      dismissCallNotifications(callId);
      endNativeCall(callId, "answered");
      callAudio.startRinging();
    });
    return () => sub.remove();
  }, []);

  const toggleMute = useCallback(() => {
    const muted = !callRef.current.muted;
    peerRef.current?.setMuted(muted);
    update({ muted });
    setNativeMuted(callRef.current.callId, muted); // keep CallKit's button in sync
  }, [update]);

  // CallKit's mute button (lock screen / in-call UI) → in-app mute.
  useEffect(
    () =>
      onNativeMute((callId, muted) => {
        if (callId !== callRef.current.callId || callRef.current.muted === muted) return;
        peerRef.current?.setMuted(muted);
        update({ muted });
      }),
    [update]
  );

  const toggleSpeaker = useCallback(() => {
    const speakerOn = !callRef.current.speakerOn;
    callAudio.setSpeaker(speakerOn);
    update({ speakerOn });
  }, [update]);

  // ---------------------------------------------------------- socket events

  useEffect(() => {
    const onIncoming = (incoming: ServerCall) => {
      const current = callRef.current;
      console.log(`[Call] incoming ${incoming.callId} from ${incoming.caller?.name} (app ${AppState.currentState})`);
      if (current.callId === incoming.callId) return; // re-delivered after reconnect
      if (current.phase !== "idle" && current.phase !== "ended") return; // server already guards busy
      clearTimers();
      const caller: CallParty = incoming.caller;
      update({
        ...IDLE_CALL,
        phase: "incoming",
        callId: incoming.callId,
        rideId: incoming.rideId,
        ticketId: (incoming as any).ticketId ?? null,
        kind: (incoming as any).kind ?? "ride",
        peer: caller,
        isCaller: false,
      });
      if (notificationState.takePendingAccept(incoming.callId)) {
        acceptRef.current(); // "Accept" was tapped on the notification / CallKit
        return;
      }
      // Foreground: the in-app screen takes over (no second ring from the OS).
      // Background (woken by VoIP / full-screen push): CallKit / Notifee keep ringing.
      if (AppState.currentState === "active" && Platform.OS === "ios") {
        // iOS: every call rings through VoIP / CallKit, the app open too. The
        // in-app screen shows the call without its own ringtone, unless
        // CallKit never gets the call (no VoIP token, push failed).
        dismissCallNotifications(incoming.callId);
        waitForCallKitRinging(incoming.callId).then((ringing) => {
          const cur = callRef.current;
          if (ringing || cur.callId !== incoming.callId || cur.phase !== "incoming") return;
          console.log(`[Call] ${incoming.callId}: no VoIP ring reached CallKit → ringing in the app`);
          callAudio.startRinging();
        });
      } else if (AppState.currentState === "active") {
        dismissCallNotifications(incoming.callId);
        endNativeCall(incoming.callId, "answered");
        callAudio.startRinging();
      } else if (Platform.OS === "android") {
        // Android, app in the background with a live socket: ring with the
        // full-screen call UI now. Don't depend on the push alone (it can be
        // delayed, or skipped if the server missed our app-state change).
        // The server's call:ended (socket) or call_ended (push) removes it.
        showAndroidIncomingCall({
          callId: incoming.callId,
          callerName: caller?.name,
          rideId: incoming.rideId,
          ringMs: 45000,
        });
      }
    };

    const onAccepted = async (accepted: ServerCall) => {
      const current = callRef.current;
      console.log(`[Call] ${accepted.callId} accepted by callee`);
      if (current.callId !== accepted.callId || current.phase !== "outgoing") return;
      update({ phase: "connecting" });
      callAudio.startActive(current.speakerOn);
      const peer = createPeer(accepted.callId);
      try {
        if (await preparePeer(peer, accepted.callId)) await peer.createOffer();
      } catch (err) {
        peer.close();
        console.warn("[call] could not start media:", err);
        socket.emit("call:end", { callId: accepted.callId });
        finishLocally("mic_denied");
      }
    };

    const onSignal = ({ callId, data }: { callId: string; data: Signal }) => {
      if (callRef.current.callId !== callId) return;
      if (peerRef.current) peerRef.current.handleSignal(data);
      else earlySignals.current.push(data);
    };

    const onEnded = ({ callId, reason }: { callId: string; reason: EndReason }) => {
      if (callRef.current.callId !== callId) return;
      finishLocally(reason);
    };

    const onDisconnect = () => {
      setRegistered(false);
      const { phase } = callRef.current;
      if (phase !== "idle" && phase !== "ended") finishLocally("disconnected");
    };

    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:signal", onSignal);
    socket.on("call:ended", onEnded);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:signal", onSignal);
      socket.off("call:ended", onEnded);
      socket.off("disconnect", onDisconnect);
    };
  }, [createPeer, finishLocally, socket, update]);

  // --------------------------------------------- registration + app state

  useEffect(() => {
    let cancelled = false;

    const register = async () => {
      const token = await getToken().catch(() => null);
      if (cancelled) return;
      if (!token) {
        setRegistered(false);
        if (socket.connected) socket.emit("call:unregister");
        return;
      }
      const res = await emitAck("call:register", { token, role, appState: AppState.currentState });
      if (cancelled) return;
      setRegistered(!!res.ok);
      socket.emit("call:app-state", { state: AppState.currentState });
    };

    registerRef.current = register;
    if (socket.connected) register();
    else ensureConnected?.();
    socket.on("connect", register);

    const sub = AppState.addEventListener("change", (state) => {
      socket.emit("call:app-state", { state });
    });

    return () => {
      cancelled = true;
      if (registerRef.current === register) registerRef.current = null;
      socket.off("connect", register);
      sub.remove();
    };
  }, [emitAck, ensureConnected, getToken, role, sessionKey, setRegistered, socket]);

  // Logged out mid-call → hang up.
  useEffect(() => {
    if (!sessionKey && callRef.current.phase !== "idle") hangup("signed out");
  }, [hangup, sessionKey]);

  useEffect(
    () => () => {
      clearTimers();
      releaseMedia();
    },
    [releaseMedia]
  );

  // Minimize: hide the full-screen UI only; WebRTC, CallKit and InCallManager
  // stay exactly as they are. Any new ring/end brings the full screen back.
  const [minimized, setMinimized] = useState(false);
  const minimizable = call.phase === "outgoing" || call.phase === "connecting" || call.phase === "active";
  useEffect(() => {
    if (!minimizable && minimized) setMinimized(false);
  }, [minimizable, minimized]);
  const minimizeCall = useCallback(() => setMinimized(true), []);
  const expandCall = useCallback(() => setMinimized(false), []);

  const value = useMemo<CallContextValue>(
    () => ({
      call,
      minimized: minimized && minimizable,
      minimizeCall,
      expandCall,
      canStartCall: !!sessionKey && call.phase === "idle",
      callServiceReady: registered,
      ensureCallReady,
      startCall,
      accept,
      reject,
      hangup,
      toggleMute,
      toggleSpeaker,
    }),
    [accept, call, hangup, registered, reject, startCall, ensureCallReady, sessionKey, toggleMute, toggleSpeaker, minimized, minimizable, minimizeCall, expandCall]
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      <CallScreen
        call={call}
        onAccept={accept}
        onReject={reject}
        onHangup={hangup}
        onToggleMute={toggleMute}
        onToggleSpeaker={toggleSpeaker}
        onMinimize={minimizeCall}
        minimized={minimized && minimizable}
      />
      {minimized && minimizable && (
        <CallPill call={call} onExpand={expandCall} onToggleMute={toggleMute} onHangup={hangup} />
      )}
    </CallContext.Provider>
  );
}
