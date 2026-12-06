/**
 * Native push token helpers.
 *
 * iOS: the native Apple (APNs) device token is sent to the server next to the
 * Expo token so the server can push to iOS directly through Apple.
 * Android: returns {} and keeps using Expo.
 *
 * IMPORTANT (loop guard): reading a push token (getDevicePushTokenAsync or
 * getExpoPushTokenAsync) makes iOS/Android fire the push-token listener with
 * the SAME token. Reacting to that echo by re-reading the token fires it again
 * → endless loop. `isNewNativeToken` filters echoes so listeners only act on a
 * real rotation.
 */
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

export type ApnsFields = { apnsToken?: string; apnsEnvironment?: "development" | "production" };

let cached: string | null = null;
let inflight: Promise<string | null> | null = null;
let lastSeenNative: string | null = null;

const readApnsToken = (): Promise<string | null> => {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = Notifications.getDevicePushTokenAsync()
      .then((t) => {
        cached = typeof t.data === "string" ? t.data : null;
        if (cached) lastSeenNative = cached; // the listener echo of this read is not "new"
        console.log(`[Push] native APNs token ${cached ? `${cached.slice(0, 10)}…` : "unavailable"}`);
        return cached;
      })
      .catch((e) => {
        console.warn("[Push] could not read native APNs token", (e as Error)?.message);
        return null;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
};

export async function getApnsFields(): Promise<ApnsFields> {
  if (Platform.OS !== "ios") return {};
  const token = await readApnsToken();
  // Dev builds (Xcode / EAS development) use Apple's sandbox; the server
  // also retries the other environment if Apple says the token is wrong.
  return token ? { apnsToken: token, apnsEnvironment: __DEV__ ? "development" : "production" } : {};
}

/**
 * Call from addPushTokenListener with the event's token.
 * Returns true only for a genuinely new native token (a rotation); the
 * first event after launch and repeats of a known token are echoes → false.
 */
export function isNewNativeToken(token: unknown): boolean {
  const t = typeof token === "string" ? token : null;
  if (!t) return false;
  if (lastSeenNative === null) {
    lastSeenNative = t; // startup registration already uploads this one
    return false;
  }
  if (t === lastSeenNative) return false;
  console.log(`[Push] native token rotated → ${t.slice(0, 10)}…`);
  lastSeenNative = t;
  if (Platform.OS === "ios") cached = t;
  return true;
}

/** Kept for compatibility; prefer isNewNativeToken. */
export const resetApnsTokenCache = () => {
  cached = null;
};
