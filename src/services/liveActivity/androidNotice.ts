/**
 * Android's counterpart to the iOS Live Activity: one ongoing notification per
 * delivery (or abandoned draft), pinned at the top of the shade and shown on
 * the lock screen, with a stage progress bar and an ETA countdown.
 *
 * It implements the exact interface `native.ts` expects from the iOS module
 * (start / update / end / endAll / getRunningActivities), so the draft and
 * delivery logic above it runs unchanged on both platforms.
 *
 * Differences from iOS worth knowing:
 *   • No push tokens: the server cannot update this card while the app is
 *     closed. It refreshes whenever the app is running (socket + ride polls)
 *     and on every ride push the app handles.
 *   • Silent by default (low-importance channel); milestone updates that iOS
 *     shows as an alert use a high-importance channel instead, so the phone
 *     buzzes once for "Rider assigned", "Arriving", …
 */
import { Linking, Platform } from "react-native";
import type {
  ActivityKind,
  DeliveryActivityAttributes,
  DeliveryActivityState,
  DeliveryStage,
  RunningActivity,
} from "./types";

type Notifee = typeof import("@notifee/react-native");

let mod: Notifee | null | undefined;
const notifee = (): Notifee | null => {
  if (Platform.OS !== "android") return null;
  if (mod === undefined) {
    try {
      mod = require("@notifee/react-native") as Notifee;
    } catch {
      mod = null;
    }
  }
  return mod;
};

const QUIET_CHANNEL = "pickars_live_delivery";
const ALERT_CHANNEL = "pickars_live_delivery_alerts";
const TAG = "pickars_live";
const BRAND_RED = "#FF0000";

/** How far along the bar is, per stage. */
const PROGRESS: Record<DeliveryStage, number> = {
  draft: 0,
  searching: 15,
  search_timed_out: 15,
  assigned: 35,
  at_pickup: 50,
  in_transit: 75,
  arriving: 90,
  delivered: 100,
  cancelled: 0,
};

type Entry = { attrs: DeliveryActivityAttributes; state: DeliveryActivityState };
const running = new Map<string, Entry>();

let channelsReady: Promise<void> | null = null;
const ensureChannels = () => {
  const n = notifee();
  if (!n) return Promise.resolve();
  if (!channelsReady) {
    const { default: api, AndroidImportance, AndroidVisibility } = n;
    channelsReady = Promise.all([
      api.createChannel({
        id: QUIET_CHANNEL,
        name: "Live delivery updates",
        description: "Your delivery's progress, pinned while it's under way",
        importance: AndroidImportance.LOW,
        visibility: AndroidVisibility.PUBLIC,
        vibration: false,
      }),
      api.createChannel({
        id: ALERT_CHANNEL,
        name: "Delivery milestones",
        description: "Rider assigned, at pickup, arriving, delivered",
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
      }),
    ]).then(() => undefined);
  }
  return channelsReady;
};

const progressFor = (state: DeliveryActivityState) =>
  state.stage === "draft"
    ? Math.round(Math.max(0, Math.min(1, state.draftCompletion ?? 0)) * 100)
    : PROGRESS[state.stage] ?? 0;

const short = (address: string) => String(address || "").split(",")[0];

/** Notification text allows simple HTML; keep user text from being read as tags. */
const esc = (t: string) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Same shape as the iOS card: "Arriving in 4 minutes", then plate · rider · vehicle, then price. */
const titleFor = (state: DeliveryActivityState) => {
  const done = state.stage === "delivered" || state.stage === "cancelled";
  const mins = state.etaAt && state.etaAt > Date.now() ? Math.max(1, Math.round((state.etaAt - Date.now()) / 60000)) : state.etaMinutes;
  if (!done && mins) return mins <= 1 ? "Arriving now" : `Arriving in ${mins} minutes`;
  return state.headline;
};

const bodyFor = (attrs: DeliveryActivityAttributes, state: DeliveryActivityState) => {
  const plate = state.riderPlate ? `<b>${esc(String(state.riderPlate).toUpperCase())}</b>` : "";
  const who = [state.riderName, state.riderVehicle].filter(Boolean).map((x) => esc(String(x))).join(" · ");
  const line1 = [plate, who].filter(Boolean).join("  ") || esc(state.detail || "");
  const price = state.priceLabel ? `<b>${esc(state.priceLabel)}</b> ${state.isPaid ? "· Paid" : "· Due"}` : "";
  const route = `${esc(short(attrs.pickupAddress))} → <font color="${BRAND_RED}">${esc(short(attrs.dropoffAddress))}</font>`;
  return { body: line1 || route, route, price };
};

const display = async (
  attrs: DeliveryActivityAttributes,
  state: DeliveryActivityState,
  opts: { alert?: { title: string; body: string } | null; final?: boolean; dismissAfterMs?: number } = {}
) => {
  const n = notifee();
  if (!n) return false;
  await ensureChannels();
  const { default: api, AndroidStyle, AndroidVisibility, AndroidCategory } = n;
  const { body, route, price } = bodyFor(attrs, state);
  const etaFuture = !!state.etaAt && state.etaAt > Date.now();
  const finished = state.stage === "delivered" || state.stage === "cancelled";
  const title = `<b>${esc(opts.alert?.title ?? titleFor(state))}</b>`;

  await api.displayNotification({
    id: attrs.orderRef,
    title,
    subtitle: state.priceLabel ?? undefined,
    body: opts.alert ? esc(opts.alert.body) : body,
    data: { type: "live_delivery", orderRef: attrs.orderRef, kind: attrs.kind, stage: state.stage, url: attrs.deepLink },
    android: {
      channelId: opts.alert ? ALERT_CHANNEL : QUIET_CHANNEL,
      tag: TAG,
      smallIcon: "notification_icon",
      largeIcon: require("../../../assets/images/icon.png"),
      color: BRAND_RED,
      category: AndroidCategory.PROGRESS,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: !opts.final,
      autoCancel: !!opts.final,
      onlyAlertOnce: !opts.alert,
      showTimestamp: etaFuture,
      ...(etaFuture
        ? { timestamp: state.etaAt!, showChronometer: true, chronometerDirection: "down" as const }
        : {}),
      progress: finished ? undefined : { max: 100, current: progressFor(state) },
      style: { type: AndroidStyle.BIGTEXT, text: [opts.alert ? esc(opts.alert.body) : body, route, price].filter(Boolean).join("<br/>") },
      pressAction: { id: "default", launchActivity: "default" },
      ...(opts.dismissAfterMs ? { timeoutAfter: opts.dismissAfterMs } : {}),
    },
  });
  return true;
};

// Cards outlive the JS process (the app can be killed mid-delivery). Learn
// about them at start-up so reconcile() can end the ones whose ride is over.
let hydrated = false;
const hydrate = async () => {
  if (hydrated) return;
  hydrated = true;
  const n = notifee();
  if (!n) return;
  try {
    const shown = await n.default.getDisplayedNotifications();
    for (const s of shown) {
      const d = s.notification?.data as Record<string, string> | undefined;
      if (d?.type !== "live_delivery" || !d.orderRef || running.has(d.orderRef)) continue;
      running.set(d.orderRef, {
        attrs: {
          kind: (d.kind as ActivityKind) ?? "delivery",
          orderRef: d.orderRef,
          pickupAddress: "",
          dropoffAddress: "",
          stopCount: 1,
          deliveryMode: "multi_dropoff",
          deepLink: d.url ?? "pickars://",
          startedAt: Date.now(),
        },
        state: { stage: (d.stage as DeliveryStage) ?? "searching", headline: s.notification?.title ?? "", detail: "", updatedAt: Date.now() },
      });
    }
  } catch {
    /* nothing displayed, or an older build */
  }
};

// Tapping the card while the app is open takes you to the delivery.
let pressWired = false;
const wirePress = () => {
  const n = notifee();
  if (!n || pressWired) return;
  pressWired = true;
  n.default.onForegroundEvent(({ type, detail }) => {
    const d = detail.notification?.data as Record<string, string> | undefined;
    if (type === n.EventType.PRESS && d?.type === "live_delivery" && d.url && /^pickars[a-z]*:\/\//i.test(d.url)) {
      Linking.openURL(d.url).catch(() => undefined);
    }
  });
};

if (Platform.OS === "android") {
  hydrate();
}

/** Same shape as the iOS native module, see native.ts. */
export const androidLiveNotice = {
  isSupported: () => !!notifee(),
  supportsPushToStart: () => false,
  observePushToStartToken: () => false,

  getRunningActivities: (): RunningActivity[] =>
    [...running.values()].map(({ attrs, state }) => ({
      orderRef: attrs.orderRef,
      kind: attrs.kind,
      stage: state.stage,
      activityId: attrs.orderRef,
    })),

  async start(attrs: DeliveryActivityAttributes, state: DeliveryActivityState): Promise<string | null> {
    wirePress();
    const ok = await display(attrs, state);
    if (!ok) return null;
    running.set(attrs.orderRef, { attrs, state });
    return attrs.orderRef;
  },

  async update(
    orderRef: string,
    state: DeliveryActivityState,
    _stale: number | null,
    alert: { title: string; body: string } | null
  ): Promise<boolean> {
    const entry = running.get(orderRef);
    if (!entry) return false;
    // A card restored by hydrate() has no addresses; keep what we had.
    const ok = await display(entry.attrs, state, { alert });
    if (ok) running.set(orderRef, { attrs: entry.attrs, state });
    return ok;
  },

  async end(orderRef: string, state: DeliveryActivityState | null, dismissAfterSeconds: number | null): Promise<boolean> {
    const n = notifee();
    const entry = running.get(orderRef);
    running.delete(orderRef);
    if (!n) return false;
    if (entry && state && dismissAfterSeconds && dismissAfterSeconds > 0) {
      // Close on "Delivered" for a moment instead of vanishing mid-delivery.
      await display(entry.attrs, state, { final: true, dismissAfterMs: dismissAfterSeconds * 1000 });
      return true;
    }
    await n.default.cancelNotification(orderRef).catch(() => undefined);
    return true;
  },

  async endAll(): Promise<number> {
    const n = notifee();
    await hydrate();
    const refs = [...running.keys()];
    running.clear();
    if (n) await Promise.all(refs.map((r) => n.default.cancelNotification(r).catch(() => undefined)));
    return refs.length;
  },

  addListener: () => ({ remove: () => undefined }),
};
