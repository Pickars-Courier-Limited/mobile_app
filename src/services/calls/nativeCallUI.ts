/**
 * Native call UI: CallKit (iOS) and full-screen call notifications (Android).
 *
 *   iOS incoming  PushKit VoIP push → native PickarsVoipBootstrap.m reports
 *                 the call to CallKit *before JS starts* (required by iOS 13+,
 *                 and the only way it works from a killed state). The JS
 *                 'notification' listener below double-checks and reports it
 *                 if, for any reason, CallKit doesn't have it yet.
 *   iOS outgoing  RNCallKeep.startCall → CallKit owns the call (green status
 *                 bar, Recents, Bluetooth/CarPlay buttons, mute sync).
 *   Android       Data-only push → background task → Notifee full-screen UI
 *                 on incoming_calls_fullscreen + react-native-callkeep in
 *                 self-managed mode (Telecom).
 *
 * The call id is a UUID and doubles as the CallKit UUID / notification id.
 * All traces are prefixed [CallKit], [VoIP] or [Notifee] so you can filter.
 */
import { getDeviceId } from "@/services/device/deviceInfo";
import { AppState, Platform } from "react-native";
import { notificationState } from "@/services/notifications/notificationState";
import { declineCallViaApi } from "@/services/notifications/declineCall";
import { notificationAppConfig } from "@/services/notifications/appConfig";
import { ACTION_ACCEPT_CALL, ACTION_DECLINE_CALL, RINGTONE_SOUND } from "@/services/notifications/constants";
import { canUseFullScreenIntent, releaseCallWake, wakeScreenForCall } from "@/services/calls/androidCallSupport";

const logCK = (...a: unknown[]) => console.log("[CallKit]", ...a);
const logVoip = (...a: unknown[]) => console.log("[VoIP]", ...a);
const logNf = (...a: unknown[]) => console.log("[Notifee]", ...a);
const warn = (tag: string, ...a: unknown[]) => console.warn(tag, ...a);

// Native modules are optional at runtime (Expo Go / old builds): require lazily.
const load = <T,>(name: string, get: () => T): T | null => {
  try {
    return get();
  } catch (e) {
    warn("[CallKit]", `native module ${name} not available in this build`, (e as Error)?.message);
    return null;
  }
};
let ckMod: any;
let vpMod: any;
let nfMod: any;
const CallKeep = () => (ckMod === undefined ? (ckMod = load("react-native-callkeep", () => require("react-native-callkeep").default)) : ckMod);
const VoipPush = () =>
  Platform.OS !== "ios"
    ? null
    : vpMod === undefined
      ? (vpMod = load("react-native-voip-push-notification", () => require("react-native-voip-push-notification").default))
      : vpMod;
const Notifee = () =>
  Platform.OS !== "android"
    ? null
    : nfMod === undefined
      ? (nfMod = load("@notifee/react-native", () => require("@notifee/react-native")))
      : nfMod;

const FS_CHANNEL = "incoming_calls_fullscreen";
const nativeCalls = new Set<string>(); // calls CallKit/Telecom currently knows about
const answeredNatively = new Set<string>(); // answered from CallKit / full-screen UI
// Outgoing CallKit calls: when we asked CallKit to start them, and whether it confirmed.
const outgoing = new Map<string, { startedAt: number; confirmed: boolean; connected?: boolean }>();
/**
 * The caller registers its side of the call with CallKit under a DIFFERENT
 * UUID than the callee (derived from the call id). Same UUID on both sides
 * collides when both apps run on one iPhone: iOS rejects the second report
 * ("callUUIDAlreadyExists") and ends the first call.
 */
const callerUuidFor = (callId: string) => `${callId[0] === "c" ? "d" : "c"}${callId.slice(1)}`.toLowerCase();
const outgoingUuid = new Map<string, string>(); // call id → CallKit uuid (outgoing)
const ckToCall = new Map<string, string>(); // CallKit uuid → call id (outgoing)
const ckUuid = (callId: string) => outgoingUuid.get(callId) ?? callId;
const detachedOutgoing = new Set<string>(); // CallKit dropped/refused these: ignore its later events
const endedByUs = new Set<string>();
let endRequestHandler: ((callId: string) => boolean) | null = null;
let muteHandler: ((callId: string, muted: boolean) => void) | null = null;
let voipToken: string | null = null;
let initialised = false;
let setupDone: Promise<unknown> = Promise.resolve();

const norm = (uuid: string) => String(uuid).toLowerCase();
/** CallKit event uuid → our call id. */
const fromCk = (uuid: string) => {
  const n = norm(uuid);
  return ckToCall.get(n) ?? n;
};

// ───────────────────────── VoIP token (iOS) ─────────────────────────

/**
 * A sign-in claimed this phone but PushKit had not produced a token yet: the
 * first upload afterwards carries the claim instead.
 */
let claimPending = false;

/**
 * Uploads this phone's VoIP token. `claim` is true only at sign-in: calls then
 * ring this phone alone. Launches and token refreshes never move calls away
 * from the phone the user signed in on last.
 */
export async function syncVoipToken({ claim = false }: { claim?: boolean } = {}): Promise<void> {
  if (Platform.OS !== "ios") return;
  if (claim) claimPending = true;
  if (!voipToken) {
    logVoip("sync skipped: no VoIP token yet (waiting for PushKit 'register')");
    return;
  }
  try {
    const auth = await notificationAppConfig.getToken();
    if (!auth) {
      logVoip("sync skipped: not logged in yet; will upload after login");
      return;
    }
    const path = (notificationAppConfig.role as string) === "rider" ? "voip-rider" : "voip";
    const url = `${notificationAppConfig.baseUrl()}/api/v1/notification/devices/${path}`;
    const environment = __DEV__ ? "development" : "production";
    logVoip(`uploading token ${voipToken.slice(0, 12)}… (${environment}) → POST ${url}`);
    const deviceId = await getDeviceId();
    const sendClaim = claimPending;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth}`,
        "X-Device-Id": deviceId,
      },
      body: JSON.stringify({ token: voipToken, environment, claim: sendClaim }),
    });
    const body = await res.text();
    if (res.ok) {
      if (sendClaim) claimPending = false;
      logVoip(`server saved VoIP token ✅ (${res.status})${sendClaim ? " — calls now ring this phone only" : ""} ${body}`);
    }
    else warn("[VoIP]", `server rejected VoIP token ❌ (${res.status}) ${body}`);
  } catch (e) {
    warn("[VoIP]", "token upload failed ❌", (e as Error)?.message ?? e);
  }
}

// ───────────────────────── Android full-screen ─────────────────────────

const androidShown = new Set<string>(); // calls this JS runtime already showed full-screen

/**
 * How long the Android ring should last. Prefers `ringMs` (relative, sent by
 * the server on Android pushes only): `expiresAt` is the server's clock, and a
 * phone whose clock runs ahead would think the call had already expired.
 */
const androidRingMs = (data: { expiresAt?: number | null; ringMs?: number | null }) => {
  if (typeof data.ringMs === "number" && data.ringMs > 0) return Math.min(data.ringMs, 60000);
  return (data.expiresAt ?? Date.now() + 45000) - Date.now();
};

export async function showAndroidIncomingCall(data: {
  callId: string;
  callerName?: string | null;
  rideId?: string | null;
  expiresAt?: number | null;
  ringMs?: number | null;
}): Promise<void> {
  if (Platform.OS !== "android") return;
  const notifee = Notifee();
  if (!notifee) {
    warn("[Notifee]", "not available: cannot show full-screen call", data.callId);
    return;
  }
  if (androidShown.has(data.callId)) {
    logNf(`call ${data.callId} already showing (socket + push both delivered it)`);
    return;
  }
  const { default: api, AndroidCategory, AndroidImportance, AndroidVisibility } = notifee;
  const remaining = androidRingMs(data);
  if (remaining <= 0) {
    logNf(`call ${data.callId} already expired, not showing`);
    return;
  }
  androidShown.add(data.callId);
  initNativeCallUI();
  // The ringing UI comes first and never waits on Telecom: Telecom is only
  // registered after the notification is up (see the end of this function).
  try {
    await api.createChannel({
      id: FS_CHANNEL,
      name: "Incoming calls (full screen)",
      importance: AndroidImportance.HIGH,
      sound: RINGTONE_SOUND.replace(/\.wav$/, ""),
      vibration: true,
      vibrationPattern: [300, 700, 300, 700],
      bypassDnd: true,
      visibility: AndroidVisibility.PUBLIC,
    });
    await api.displayNotification({
      id: data.callId,
      title: `📞 ${data.callerName || "Pickars"}`,
      body: "Incoming Pickars call",
      data: { type: "incoming_call", callId: data.callId, rideId: data.rideId ?? "" },
      android: {
        channelId: FS_CHANNEL,
        category: AndroidCategory.CALL,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        loopSound: true,
        ongoing: true,
        autoCancel: false,
        timeoutAfter: remaining,
        smallIcon: "notification_icon",
        pressAction: { id: "default", launchActivity: "default" },
        fullScreenAction: { id: "default", launchActivity: "default" },
        actions: [
          { title: "Decline", pressAction: { id: ACTION_DECLINE_CALL } },
          { title: "Accept", pressAction: { id: ACTION_ACCEPT_CALL, launchActivity: "default" } },
        ],
      },
    });
  } catch (e) {
    androidShown.delete(data.callId); // let a later push / socket event try again
    warn("[Notifee]", `could not show full-screen call ${data.callId}`, (e as Error)?.message);
    return;
  }
  logNf(`full-screen incoming call shown ${data.callId} (rings ${Math.round(remaining / 1000)}s)`);
  // Light the screen whatever Android decides about the full-screen intent:
  // without that permission (Android 14+) the call is only a notification,
  // and a notification alone never turns a dark screen on.
  const fsiAllowed = canUseFullScreenIntent();
  const woke = wakeScreenForCall(remaining);
  logNf(`screen wake: ${woke ? "turned the screen on" : "screen already on"} · full-screen intent ${fsiAllowed ? "allowed" : "DENIED (lock screen shows the notification only)"}`);
  try {
    await setupDone;
    if (!nativeCalls.has(data.callId)) {
      CallKeep()?.displayIncomingCall(data.callId, data.callerName || "Pickars", data.callerName || "Pickars", "generic", false);
      nativeCalls.add(data.callId);
      logCK(`Android Telecom: displayIncomingCall ${data.callId}`);
    }
  } catch (e) {
    warn("[CallKit]", "Android Telecom registration failed (Notifee UI still rings)", (e as Error)?.message);
  }
}

const handleNotifeeEvent = async ({ type, detail }: any, background: boolean) => {
  const notifee = Notifee();
  if (!notifee) return;
  const { EventType } = notifee;
  const callId = detail?.notification?.data?.callId as string | undefined;
  if (!callId) return;
  const action = detail?.pressAction?.id;
  logNf(`event type=${type} action=${action ?? "-"} call=${callId} background=${background}`);
  if (type === EventType.ACTION_PRESS && action === ACTION_DECLINE_CALL) {
    releaseCallWake();
    await notifee.default.cancelNotification(callId);
    endedByUs.add(callId);
    try {
      CallKeep()?.reportEndCallWithUUID(callId, 2);
    } catch {
      /* ignore */
    }
    nativeCalls.delete(callId);
    await declineCallViaApi(callId);
  } else if (type === EventType.ACTION_PRESS && action === ACTION_ACCEPT_CALL) {
    releaseCallWake();
    await notifee.default.cancelNotification(callId);
    answeredNatively.add(callId);
    notificationState.setPendingAccept(callId);
  } else if (type === EventType.PRESS && !background) {
    await notifee.default.cancelNotification(callId);
  }
};

/** Must be registered at module scope of the app entry (headless). */
export function registerNativeCallBackgroundHandlers() {
  const notifee = Notifee();
  notifee?.default.onBackgroundEvent((e: any) => handleNotifeeEvent(e, true));
}

// ───────────────────────── incoming with the app open (iOS) ─────────────────────────

/**
 * iOS: every incoming call rings through VoIP / CallKit, the app open too.
 * Resolves true once CallKit has this call (the VoIP push arrived), false if
 * it doesn't within timeoutMs (no VoIP token, push failed): the caller then
 * rings in the app instead, so a call is never silent.
 */
export async function waitForCallKitRinging(callId: string, timeoutMs = 4000): Promise<boolean> {
  if (Platform.OS !== "ios") return false;
  const ck = CallKeep();
  if (!ck) return false;
  const id = norm(callId);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (nativeCalls.has(id)) return true;
    try {
      const calls: any[] = ((await ck.getCalls()) as any[]) || [];
      if (calls.some((c) => norm(c.callUUID) === id)) {
        nativeCalls.add(id); // so a hang-up / cancel also ends the CallKit ring
        return true;
      }
    } catch {
      /* keep polling */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  logCK(`incoming ${callId}: not on CallKit after ${timeoutMs} ms (no VoIP ring)`);
  return false;
}

// ───────────────────────── outgoing (iOS CallKit) ─────────────────────────

/** Caller side: register the outgoing call with CallKit. */
export function startNativeOutgoingCall(callId: string, peerName: string) {
  if (Platform.OS !== "ios") return;
  const ck = CallKeep();
  if (!ck) return;
  try {
    const uuid = callerUuidFor(callId);
    outgoingUuid.set(callId, uuid);
    ckToCall.set(uuid, callId);
    outgoing.set(callId, { startedAt: Date.now(), confirmed: false });
    nativeCalls.add(callId);
    ck.startCall(uuid, peerName || "Pickars", peerName || "Pickars", "generic", false);
    logCK(`outgoing startCall ${callId} → ${peerName}`);
  } catch (e) {
    warn("[CallKit]", "startCall failed", (e as Error)?.message);
  }
}

/** Caller side: callee answered and media connected. */
export function markOutgoingConnected(callId: string | null | undefined) {
  if (!callId || Platform.OS !== "ios" || !nativeCalls.has(callId)) return;
  const out = outgoing.get(callId);
  if (out) {
    out.confirmed = true;
    out.connected = true;
  }
  try {
    CallKeep()?.reportConnectedOutgoingCallWithUUID(ckUuid(callId));
    logCK(`outgoing connected ${callId}`);
  } catch (e) {
    warn("[CallKit]", "reportConnectedOutgoingCall failed", (e as Error)?.message);
  }
}

/** Android: tell Telecom the call is connected (after in-app accept). */
export function markNativeCallActive(callId: string | null | undefined) {
  if (!callId || Platform.OS !== "android" || !nativeCalls.has(callId)) return;
  try {
    CallKeep()?.setCurrentCallActive(callId);
    logCK(`Android Telecom: call active ${callId}`);
  } catch {
    /* not registered with Telecom */
  }
}

/** Keep CallKit's mute button in step with the in-app mute button. */
export function setNativeMuted(callId: string | null | undefined, muted: boolean) {
  if (!callId || !nativeCalls.has(callId)) return;
  try {
    CallKeep()?.setMutedCall(ckUuid(callId), muted);
  } catch {
    /* ignore */
  }
}

// ───────────────────────── ending ─────────────────────────

const reportEnd = (callId: string, reason: number, why: string) => {
  const uuid = ckUuid(callId);
  outgoing.delete(callId);
  detachedOutgoing.delete(callId);
  outgoingUuid.delete(callId);
  const ck = CallKeep();
  if (!ck || !nativeCalls.has(callId)) return;
  endedByUs.add(callId);
  nativeCalls.delete(callId);
  try {
    ck.reportEndCallWithUUID(uuid, reason);
    logCK(`reportEndCall ${callId} reason=${reason} (${why})`);
  } catch (e) {
    warn("[CallKit]", "reportEndCall failed", (e as Error)?.message);
  }
};

/** Remove the native ringing UI (ended remotely, answered in app, expired). */
export async function endNativeCall(callId: string | null | undefined, reason: "remote" | "answered" | "missed" = "remote") {
  if (!callId) return;
  if (!(reason === "answered" && answeredNatively.has(callId))) {
    // CXCallEndedReason: 2 remoteEnded, 3 unanswered, 4 answeredElsewhere
    reportEnd(callId, reason === "answered" ? 4 : reason === "missed" ? 3 : 2, reason);
  }
  if (Platform.OS === "android") releaseCallWake(); // the ring is over or the app took it over
  const notifee = Notifee();
  if (notifee) await notifee.default.cancelNotification(callId).catch(() => undefined);
}

/** The in-app call finished (any reason): remove CallKit / full-screen UI. */
export function finishNativeCall(callId: string | null | undefined) {
  if (!callId) return;
  reportEnd(callId, 2, "call finished");
  answeredNatively.delete(callId);
  if (Platform.OS === "android") releaseCallWake();
  const notifee = Notifee();
  notifee?.default.cancelNotification(callId).catch(() => undefined);
}

/** CallContext registers how to end/reject a call when CallKit's red button is pressed. */
export function onNativeEndRequest(handler: (callId: string) => boolean) {
  endRequestHandler = handler;
  return () => {
    if (endRequestHandler === handler) endRequestHandler = null;
  };
}

/** CallContext registers how to apply CallKit's mute button. */
export function onNativeMute(handler: (callId: string, muted: boolean) => void) {
  muteHandler = handler;
  return () => {
    if (muteHandler === handler) muteHandler = null;
  };
}

// ───────────────────────── setup ─────────────────────────

/** VoIP push reached JS: make sure CallKit shows it (native code normally already did). */
const ensureReportedIncoming = async (payload: any) => {
  const ck = CallKeep();
  const callId = payload?.callId ? norm(payload.callId) : null;
  if (!ck || !callId) return;
  nativeCalls.add(callId);
  try {
    // The native bootstrap reports the call to CallKit before JS even starts;
    // give CallKit a moment to list it before deciding it's missing.
    await new Promise((r) => setTimeout(r, 1500));
    const calls: any[] = ((await ck.getCalls()) as any[]) || [];
    const known = calls.some((c) => norm(c.callUUID) === callId);
    if (known) {
      logCK(`incoming ${callId} already on screen (reported natively from PushKit) ✅`);
      return;
    }
    const name = payload?.callerName || "Pickars";
    ck.displayIncomingCall(callId, name, name, "generic", false);
    logCK(`incoming ${callId} was missing from CallKit → displayIncomingCall(${name})`);
  } catch (e) {
    warn("[CallKit]", "could not verify incoming call", (e as Error)?.message);
  }
};

export function initNativeCallUI() {
  if (initialised) return;
  initialised = true;

  const ck = CallKeep();
  if (ck) {
    logCK(`setup() on ${Platform.OS}…`);
    setupDone = ck
      .setup({
        ios: {
          appName: "Pickars",
          supportsVideo: false,
          maximumCallGroups: "1",
          maximumCallsPerCallGroup: "1",
          includesCallsInRecents: true,
          // Must be a sound file bundled in the iOS app (added by the
          // expo-notifications plugin "sounds" option). Under 30 s.
          ringtoneSound: RINGTONE_SOUND,
        },
        android: {
          // Self-managed: no phone-account permission dialog; Notifee draws the UI.
          selfManaged: true,
          alertTitle: "Permissions required",
          alertDescription: "Pickars needs access to your phone accounts",
          cancelButton: "Cancel",
          okButton: "OK",
          additionalPermissions: [],
          foregroundService: {
            channelId: "pickars_ongoing_call",
            channelName: "Ongoing call",
            notificationTitle: "Pickars call in progress",
          },
        },
      })
      .then((r: unknown) => logCK("setup() done ✅", r ?? ""))
      .catch((e: unknown) => warn("[CallKit]", "setup() failed ❌", (e as Error)?.message ?? e));
    if (Platform.OS === "android") {
      try {
        ck.setAvailable(true);
      } catch {
        /* ignore */
      }
    }

    ck.addEventListener("answerCall", ({ callUUID }: { callUUID: string }) => {
      const callId = fromCk(callUUID);
      logCK(`answerCall ${callId}`);
      answeredNatively.add(callId);
      nativeCalls.add(callId);
      notificationState.setPendingAccept(callId); // CallContext accepts once the call is known
    });
    ck.addEventListener("endCall", ({ callUUID }: { callUUID: string }) => {
      const callId = fromCk(callUUID);
      if (endedByUs.delete(callId)) {
        logCK(`endCall ${callId} (ours, ignored)`);
        return;
      }
      if (detachedOutgoing.has(callId)) {
        logCK(`endCall ${callId} for outgoing call CallKit already dropped → ignored`);
        return;
      }
      const out = outgoing.get(callId);
      // Outgoing call still ringing while the app is open: CallKit's UI isn't
      // on screen, so this end can't be the user (the in-app End button is
      // used instead) — it's iOS/another app. Keep the in-app call.
      const notUser = out && !out.connected && (AppState.currentState === "active" || !out.confirmed || Date.now() - out.startedAt < 2000);
      if (out && notUser) {
        // CallKit ending an outgoing call it hasn't confirmed (or within 2 s of
        // starting) isn't the user: the red button can't be reached yet. Keep
        // the in-app call alive and just drop CallKit's copy of it.
        warn(
          "[CallKit]",
          `endCall ${callId} for outgoing call ignored (confirmed=${out.confirmed}, ${Date.now() - out.startedAt}ms) → in-app call continues without CallKit`
        );
        outgoing.delete(callId);
        nativeCalls.delete(callId);
        detachedOutgoing.add(callId);
        return;
      }
      logCK(`endCall ${callId} (user pressed end/decline)`);
      outgoing.delete(callId);
      nativeCalls.delete(callId);
      answeredNatively.delete(callId);
      const handled = endRequestHandler?.(callId) ?? false;
      if (!handled) {
        logCK(`endCall ${callId}: app not in this call yet → decline via REST`);
        declineCallViaApi(callId);
      }
    });
    ck.addEventListener("didPerformSetMutedCallAction", ({ muted, callUUID }: { muted: boolean; callUUID: string }) => {
      logCK(`didPerformSetMutedCallAction muted=${muted} ${callUUID}`);
      muteHandler?.(fromCk(callUUID), muted);
    });
    ck.addEventListener("didReceiveStartCallAction", (e: { callUUID?: string; handle: string }) => {
      const id = e?.callUUID ? fromCk(e.callUUID) : "";
      logCK(`didReceiveStartCallAction ${id} ${e?.handle} → outgoing call confirmed by CallKit`);
      const out = outgoing.get(id);
      if (out) {
        out.confirmed = true;
        try {
          ck.reportConnectingOutgoingCallWithUUID(ckUuid(id));
        } catch {
          /* ignore */
        }
      }
    });
    ck.addEventListener("startCallFailed" as any, (e: { callUUID?: string; error?: string; errorCode?: string }) => {
      const id = e?.callUUID ? fromCk(e.callUUID) : "";
      warn("[CallKit]", `startCall failed ${id}: ${e?.errorCode ?? ""} ${e?.error ?? ""} → in-app call continues without CallKit`);
      outgoing.delete(id);
      detachedOutgoing.add(id);
      nativeCalls.delete(id);
    });
    ck.addEventListener("didActivateAudioSession", () => {
      logCK("didActivateAudioSession → WebRTC audio on");
      const webrtc = load("react-native-webrtc", () => require("react-native-webrtc"));
      webrtc?.RTCAudioSession?.audioSessionDidActivate?.();
    });
    ck.addEventListener("didDeactivateAudioSession", () => {
      logCK("didDeactivateAudioSession");
      const webrtc = load("react-native-webrtc", () => require("react-native-webrtc"));
      webrtc?.RTCAudioSession?.audioSessionDidDeactivate?.();
    });
    ck.addEventListener("didDisplayIncomingCall", (e: { callUUID: string; error?: string }) => {
      // CXErrorCodeIncomingCallError 2 = callUUIDAlreadyExists: it's already on
      // screen (reported natively from PushKit) — not a failure.
      if (e?.error && /incomingcall error 2|already exists/i.test(e.error)) {
        logCK(`didDisplayIncomingCall ${e.callUUID}: already on screen ✅`);
      } else if (e?.error) {
        warn("[CallKit]", `didDisplayIncomingCall ${e.callUUID} error: ${e.error}`);
      } else {
        logCK(`didDisplayIncomingCall ${e?.callUUID}`);
      }
    });
    ck.addEventListener("didLoadWithEvents", (events: { name: string; data: any }[]) => {
      // Events CallKit fired before JS was ready (e.g. answered on lock screen from killed state).
      logCK(`didLoadWithEvents: ${(events || []).map((e) => e.name).join(", ") || "none"}`);
      (events || []).forEach((e) => {
        const id = e.data?.callUUID ? fromCk(e.data.callUUID) : null;
        if (!id) return;
        if (e.name === "RNCallKeepPerformAnswerCallAction") {
          answeredNatively.add(id);
          nativeCalls.add(id);
          notificationState.setPendingAccept(id);
        } else if (e.name === "RNCallKeepPerformEndCallAction" && !endedByUs.delete(id)) {
          nativeCalls.delete(id);
          declineCallViaApi(id);
        } else if (e.name === "RNCallKeepDidDisplayIncomingCall") {
          nativeCalls.add(id);
        }
      });
    });
  }

  const vp = VoipPush();
  if (vp) {
    logVoip("listening for PushKit events (token registration is done natively at launch)");
    // NOTE: never call vp.registerVoipToken(): the native bootstrap owns PushKit.
    vp.addEventListener("register", (token: string) => {
      logVoip(`register → token ${String(token).slice(0, 12)}… (len ${String(token).length})`);
      voipToken = token;
      syncVoipToken();
    });
    vp.addEventListener("notification", (payload: any) => {
      logVoip("notification (VoIP push) received", JSON.stringify(payload));
      ensureReportedIncoming(payload);
    });
    vp.addEventListener("didLoadWithEvents", (events: { name: string; data: any }[]) => {
      logVoip(`didLoadWithEvents: ${(events || []).map((e) => e.name).join(", ") || "none"}`);
      (events || []).forEach((e) => {
        if (e.name === vp.RNVoipPushRemoteNotificationsRegisteredEvent) {
          logVoip(`register (cold start) → token ${String(e.data).slice(0, 12)}…`);
          voipToken = e.data;
          syncVoipToken();
        } else if (e.name === vp.RNVoipPushRemoteNotificationReceivedEvent) {
          logVoip("notification (cold start)", JSON.stringify(e.data));
          ensureReportedIncoming(e.data);
        }
      });
    });
  } else if (Platform.OS === "ios") {
    warn("[VoIP]", "react-native-voip-push-notification missing: iOS calls will NOT ring in background");
  }

  const notifee = Notifee();
  if (notifee) {
    notifee.default.onForegroundEvent((e: any) => handleNotifeeEvent(e, false));
    notifee.default
      .getInitialNotification()
      .then((initial: any) => {
        if (!initial) return;
        const callId = initial.notification?.data?.callId;
        logNf(`app opened from call notification ${callId} action=${initial.pressAction?.id}`);
        if (callId && initial.pressAction?.id === ACTION_ACCEPT_CALL) notificationState.setPendingAccept(callId);
        if (callId) notifee.default.cancelNotification(callId).catch(() => undefined);
      })
      .catch(() => undefined);
  }
}

export const isAppActive = () => AppState.currentState === "active";
