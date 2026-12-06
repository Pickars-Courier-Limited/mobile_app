/**
 * Admin-controlled switches for in-app calling, per platform. Read from
 * GET /api/v1/app-settings; refreshed when the app returns to the foreground.
 * Defaults to "on" until the server answers, and if it can't be reached.
 */
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { notificationAppConfig } from "@/services/notifications/appConfig";

export type InAppCallSwitches = { android: boolean; ios: boolean };

let current: InAppCallSwitches = { android: true, ios: true };
const listeners = new Set<(v: InAppCallSwitches) => void>();

const set = (v: InAppCallSwitches) => {
  current = v;
  listeners.forEach((l) => l(v));
};

export async function refreshInAppCallSettings(): Promise<InAppCallSwitches> {
  try {
    const res = await fetch(`${notificationAppConfig.baseUrl()}/api/v1/app-settings`);
    const body = await res.json();
    if (res.ok && body?.inAppCalls) set({ android: body.inAppCalls.android !== false, ios: body.inAppCalls.ios !== false });
  } catch {
    /* keep last known */
  }
  return current;
}

/** Lets the admin screen push a fresh value without waiting for a refetch. */
export const applyInAppCallSettings = (v: InAppCallSwitches) => set(v);

export const isInAppCallingEnabledHere = () => (Platform.OS === "ios" ? current.ios : current.android);

/** true when this device's platform may start in-app calls. */
export function useInAppCallsEnabled(): boolean {
  const [v, setV] = useState(current);
  useEffect(() => {
    listeners.add(setV);
    refreshInAppCallSettings();
    const sub = AppState.addEventListener("change", (s) => s === "active" && refreshInAppCallSettings());
    return () => {
      listeners.delete(setV);
      sub.remove();
    };
  }, []);
  return Platform.OS === "ios" ? v.ios : v.android;
}
