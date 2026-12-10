/**
 * "Live delivery updates" switch (Settings → Deliveries). Default: ON.
 *
 * Stored on the device, like the shake-to-report switch: a Live Activity is a
 * property of THIS phone's Lock Screen, so someone who turns it off on their
 * iPad has said nothing about their iPhone.
 *
 * Turning it off does three things, in this order:
 *   1. flips the cached flag, so every `start`/`update` call stops at once;
 *   2. ends every card on screen;
 *   3. releases the server's push tokens for those cards — without that the
 *      server would keep pushing to a card that no longer exists, and iOS
 *      would resurrect it.
 *
 * `isLiveActivityEnabled()` is deliberately synchronous: it is read on every
 * card update, and an async read there would race the update itself. The
 * stored value is loaded once at launch by LiveActivityBridge
 * (`loadLiveActivityPreference()`); until that resolves the default (on)
 * applies, which is the same answer in all but the first few hundred
 * milliseconds after a cold start for someone who turned it off.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

const KEY = "pickars.liveActivities.v1";
export const LIVE_ACTIVITY_DEFAULT = true;

let cached: boolean | null = null;
const listeners = new Set<(v: boolean) => void>();

/** Sync read for the hot path. Defaults to on until the stored value loads. */
export const isLiveActivityEnabled = (): boolean => cached ?? LIVE_ACTIVITY_DEFAULT;

/** Reads the stored value once; safe to call repeatedly. */
export const loadLiveActivityPreference = async (): Promise<boolean> => {
  if (cached !== null) return cached;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cached = raw === null ? LIVE_ACTIVITY_DEFAULT : raw === "1";
  } catch {
    cached = LIVE_ACTIVITY_DEFAULT;
  }
  return cached;
};

/**
 * Flips the switch. The teardown on "off" is injected by
 * `deliveryActivity.ts` (see `setLiveActivityTeardown`) so this file stays
 * free of ActivityKit and can be imported anywhere, Android included.
 */
type Teardown = () => Promise<void>;
let teardown: Teardown | null = null;

/** Wired once at startup; keeps the preference module free of native imports. */
export const setLiveActivityTeardown = (fn: Teardown) => {
  teardown = fn;
};

export const setLiveActivityEnabled = async (next: boolean): Promise<void> => {
  cached = next;
  listeners.forEach((l) => l(next));
  try {
    await AsyncStorage.setItem(KEY, next ? "1" : "0");
  } catch {
    /* holds for this session even if the write fails */
  }
  if (!next && teardown) {
    await teardown().catch(() => undefined);
  }
};

/** Settings-screen binding: `const [on, setOn] = useLiveActivitySetting()`. */
export function useLiveActivitySetting(): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState<boolean>(cached ?? LIVE_ACTIVITY_DEFAULT);

  useEffect(() => {
    let alive = true;
    loadLiveActivityPreference().then((v) => alive && setValue(v));
    const listener = (v: boolean) => setValue(v);
    listeners.add(listener);
    return () => {
      alive = false;
      listeners.delete(listener);
    };
  }, []);

  const set = useCallback((next: boolean) => {
    setValue(next); // optimistic: the switch must not lag the finger
    void setLiveActivityEnabled(next);
  }, []);

  return [value, set];
}
