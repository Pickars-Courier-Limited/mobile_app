/**
 * Thin wrapper over the PickarsLiveActivity native module.
 *
 * Nothing above this file may touch the native module directly: everything
 * here no-ops on Android, on iOS < 16.1, in Expo Go and on a build made before
 * the widget extension existed. That keeps every caller free of
 * Platform/version checks — `start()` simply returns null when Live Activities
 * aren't a thing on this device.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { isLiveActivityEnabled } from "./preference";
import { androidLiveNotice } from "./androidNotice";
import type {
  ActivityPushTokenEvent,
  ActivityStateChangeEvent,
  DeliveryActivityAttributes,
  DeliveryActivityState,
  RunningActivity,
} from "./types";

type Sub = { remove: () => void };

interface NativeModule {
  isSupported(): boolean;
  supportsPushToStart(): boolean;
  getRunningActivities(): RunningActivity[];
  observePushToStartToken(): boolean;
  start(
    attributes: DeliveryActivityAttributes,
    state: DeliveryActivityState,
    staleAfterSeconds: number | null
  ): Promise<string | null>;
  update(
    orderRef: string,
    state: DeliveryActivityState,
    staleAfterSeconds: number | null,
    alert: { title: string; body: string } | null
  ): Promise<boolean>;
  end(
    orderRef: string,
    state: DeliveryActivityState | null,
    dismissAfterSeconds: number | null
  ): Promise<boolean>;
  endAll(): Promise<number>;
  addListener(event: "onPushTokenChange", listener: (e: ActivityPushTokenEvent) => void): Sub;
  addListener(event: "onPushToStartTokenChange", listener: (e: { token: string }) => void): Sub;
  addListener(event: "onActivityStateChange", listener: (e: ActivityStateChangeEvent) => void): Sub;
}

// iOS: the ActivityKit module. Android: an ongoing notification with the same
// interface (androidNotice.ts), so everything above runs on both.
const native: NativeModule | null =
  Platform.OS === "ios"
    ? requireOptionalNativeModule<NativeModule>("PickarsLiveActivity")
    : Platform.OS === "android"
      ? (androidLiveNotice as unknown as NativeModule)
      : null;

const warnOnce = (() => {
  let warned = false;
  return () => {
    if (warned || Platform.OS !== "ios") return;
    warned = true;
    console.log("[LiveActivity] native module unavailable (old build or Expo Go) — skipping");
  };
})();

/**
 * Can this device show a Live Activity at all? iOS 16.1+, widget extension in
 * the build, and the user hasn't switched Live Activities off for Pickars in
 * iOS Settings.
 *
 * This is about CAPABILITY only. The app's own switch (Settings → Deliveries →
 * Live delivery updates) is a separate question answered by `isAllowed()`.
 */
export const isSupported = (): boolean => {
  if (!native) {
    warnOnce();
    return false;
  }
  try {
    return native.isSupported();
  } catch {
    return false;
  }
};

/**
 * Capability AND the user's own switch. Every start/update path goes through
 * this, which is why turning the switch off stops new cards instantly without
 * any code elsewhere having to know about the preference.
 *
 * `end` paths deliberately do NOT check it: a card that is already on screen
 * must still be removable after the switch goes off.
 */
export const isAllowed = (): boolean => isLiveActivityEnabled() && isSupported();

/** iOS 17.2+: the server can start an activity with no app involvement. */
export const supportsPushToStart = (): boolean => {
  try {
    return !!native?.supportsPushToStart();
  } catch {
    return false;
  }
};

export const getRunningActivities = (): RunningActivity[] => {
  try {
    return native?.getRunningActivities() ?? [];
  } catch {
    return [];
  }
};

export const startActivity = async (
  attributes: DeliveryActivityAttributes,
  state: DeliveryActivityState,
  staleAfterSeconds?: number
): Promise<string | null> => {
  if (!isAllowed()) return null;
  try {
    return await native!.start(attributes, state, staleAfterSeconds ?? null);
  } catch (e) {
    console.log("[LiveActivity] start failed:", (e as Error)?.message);
    return null;
  }
};

export const updateActivity = async (
  orderRef: string,
  state: DeliveryActivityState,
  options: { staleAfterSeconds?: number; alert?: { title: string; body: string } } = {}
): Promise<boolean> => {
  if (!native || !isLiveActivityEnabled()) return false;
  try {
    return await native.update(
      orderRef,
      state,
      options.staleAfterSeconds ?? null,
      options.alert ?? null
    );
  } catch (e) {
    console.log("[LiveActivity] update failed:", (e as Error)?.message);
    return false;
  }
};

export const endActivity = async (
  orderRef: string,
  finalState?: DeliveryActivityState | null,
  dismissAfterSeconds?: number
): Promise<boolean> => {
  if (!native) return false;
  try {
    return await native.end(orderRef, finalState ?? null, dismissAfterSeconds ?? null);
  } catch (e) {
    console.log("[LiveActivity] end failed:", (e as Error)?.message);
    return false;
  }
};

/** Sign-out: nothing of the previous account may stay on the Lock Screen. */
export const endAllActivities = async (): Promise<number> => {
  if (!native) return 0;
  try {
    return await native.endAll();
  } catch {
    return 0;
  }
};

export const observePushToStartToken = (): boolean => {
  try {
    return !!native?.observePushToStartToken();
  } catch {
    return false;
  }
};

export const onPushToken = (listener: (e: ActivityPushTokenEvent) => void): Sub =>
  native?.addListener("onPushTokenChange", listener) ?? { remove: () => undefined };

export const onPushToStartToken = (listener: (e: { token: string }) => void): Sub =>
  native?.addListener("onPushToStartTokenChange", listener) ?? { remove: () => undefined };

export const onActivityStateChange = (listener: (e: ActivityStateChangeEvent) => void): Sub =>
  native?.addListener("onActivityStateChange", listener) ?? { remove: () => undefined };
