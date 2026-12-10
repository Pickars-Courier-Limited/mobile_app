/**
 * Double-shake detector (expo-sensors Accelerometer, readings in g).
 *
 * A "shake" is a reading whose total force reaches `threshold` g. Two shakes
 * 180–1500 ms apart = a double shake → onDoubleShake(). After firing, the
 * detector is quiet for `cooldownMs`, and it never fires while `enabled` is
 * false (e.g. the report sheet is already open), so repeated shakes can't
 * stack sheets.
 *
 * Robustness:
 *  - expo-sensors is loaded lazily: on a build without the native module (an
 *    over-the-air update on an older binary) the feature is simply off
 *    instead of crashing the app at launch.
 *  - At launch AppState can be "unknown" on iOS; only "background" /
 *    "inactive" pause detection (the old check ignored every reading until
 *    the app had been backgrounded once).
 */
import { useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";

let accelerometer: any = undefined;
const getAccelerometer = () => {
  if (accelerometer === undefined) {
    try {
      accelerometer = require("expo-sensors").Accelerometer ?? null;
    } catch {
      accelerometer = null; // native module missing in this build
    }
  }
  return accelerometer;
};

/** true if this build can detect shakes at all. */
export const shakeSupported = () => !!getAccelerometer();

const isForeground = (s: AppStateStatus | string | null | undefined) => s !== "background" && s !== "inactive";

type Opts = { enabled: boolean; threshold?: number; cooldownMs?: number; onDoubleShake: () => void };

export function useDoubleShake({ enabled, threshold = 1.8, cooldownMs = 6000, onDoubleShake }: Opts) {
  const cb = useRef(onDoubleShake);
  cb.current = onDoubleShake;

  useEffect(() => {
    if (!enabled) return;
    const Accelerometer = getAccelerometer();
    if (!Accelerometer) return;
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    let lastPeak = 0;
    let firstShake = 0;
    let quietUntil = 0;
    let foreground = isForeground(AppState.currentState);

    (async () => {
      try {
        if (!(await Accelerometer.isAvailableAsync())) return;
        if (cancelled) return;
        Accelerometer.setUpdateInterval(50);
        sub = Accelerometer.addListener(({ x, y, z }: { x: number; y: number; z: number }) => {
          if (!foreground) return;
          const now = Date.now();
          if (now < quietUntil) return;
          const g = Math.sqrt(x * x + y * y + z * z);
          if (g < threshold || now - lastPeak < 180) return; // one peak per jolt
          lastPeak = now;
          if (firstShake && now - firstShake <= 1500) {
            firstShake = 0;
            quietUntil = now + cooldownMs;
            cb.current();
          } else {
            firstShake = now;
          }
        });
      } catch {
        /* no sensor (simulator) — feature silently off */
      }
    })();
    const appSub = AppState.addEventListener("change", (s) => {
      foreground = isForeground(s);
      firstShake = 0;
    });
    return () => {
      cancelled = true;
      sub?.remove();
      appSub.remove();
    };
  }, [enabled, threshold, cooldownMs]);
}
