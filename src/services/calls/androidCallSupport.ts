/**
 * Android-only helpers for incoming calls (native side:
 * modules/pickars-call-android). Every function is a no-op on iOS and on
 * builds without the native module, so callers need no platform checks.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

type NativeModule = {
  canUseFullScreenIntent(): boolean;
  openFullScreenIntentSettings(): boolean;
  setCallLockScreen(active: boolean): void;
  wakeScreenForCall(timeoutMs: number): boolean;
  releaseCallWake(): void;
};

const native: NativeModule | null =
  Platform.OS === "android" ? requireOptionalNativeModule<NativeModule>("PickarsCallAndroid") : null;

/** False when Android 14+ won't let incoming calls wake the screen / show over the lock screen. */
export const canUseFullScreenIntent = (): boolean => {
  try {
    return native ? native.canUseFullScreenIntent() : true;
  } catch {
    return true;
  }
};

/** Opens Settings → "Full screen notifications" for Pickars (Android 14+). */
export const openFullScreenIntentSettings = (): boolean => {
  try {
    return native ? native.openFullScreenIntentSettings() : false;
  } catch {
    return false;
  }
};

/**
 * Turns the screen on for a ringing call. Works even when Android refuses the
 * full-screen intent: the phone lights up and the lock screen shows the call
 * notification with Accept / Decline. Returns true if it woke the screen.
 */
export const wakeScreenForCall = (timeoutMs: number): boolean => {
  try {
    return native ? native.wakeScreenForCall(timeoutMs) : false;
  } catch {
    return false;
  }
};

/** Lets the screen go back to its normal timeout (call answered, declined or ended). */
export const releaseCallWake = () => {
  try {
    native?.releaseCallWake();
  } catch {
    /* older build without the module */
  }
};

let lockScreenOn = false;
/** Keep the call screen over the lock screen while a call is in progress. */
export const setAndroidCallLockScreen = (active: boolean) => {
  if (!native || active === lockScreenOn) return;
  lockScreenOn = active;
  try {
    native.setCallLockScreen(active);
  } catch {
    /* older build without the module */
  }
};
