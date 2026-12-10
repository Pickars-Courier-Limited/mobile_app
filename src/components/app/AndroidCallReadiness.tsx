/**
 * ANDROID ONLY (renders nothing, mounted only on Android from src/app/_layout, acts only when signed in).
 *
 * Checks the two device settings that silently stop an incoming call from
 * waking the phone, and asks the customer to fix them:
 *
 *  1. Full-screen notifications (Android 14+). Without it the call is only a
 *     banner: the screen stays off and nothing shows over the lock screen.
 *  2. Battery optimisation / OEM "auto-start" (Tecno, Infinix, itel, Xiaomi,
 *     Oppo, Vivo, Huawei…). These can stop FCM from waking a closed app, so the
 *     ring never reaches the phone at all.
 *
 * Runs after sign-in and whenever the app returns to the foreground. The
 * full-screen prompt shows at most once per launch, the battery prompt at most
 * every 3 days.
 */
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { appAlert } from "@/components/modals/AppAlert";
import { canUseFullScreenIntent, openFullScreenIntentSettings } from "@/services/calls/androidCallSupport";
import { useCall } from "@/contexts/CallContext";
import { useAuth } from "@/contexts/AuthContext";

const BATTERY_ASKED_AT_KEY = "pickars.calls.batteryAskedAt";
const BATTERY_REASK_MS = 3 * 24 * 60 * 60 * 1000; // battery prompt: at most every 3 days

const notifee = (): any => {
  try {
    return require("@notifee/react-native").default;
  } catch {
    return null;
  }
};

export function AndroidCallReadiness() {
  const askedFsi = useRef(false);
  const askedBattery = useRef(false);
  const busy = useRef(false);
  const { call } = useCall();
  const { isAuthenticated } = useAuth();
  const inCall = useRef(false);
  inCall.current = call.phase !== "idle" && call.phase !== "ended";

  useEffect(() => {
    if (!isAuthenticated) return; // only ask signed-in customers
    const check = async () => {
      if (busy.current || inCall.current) return; // never over a ringing / active call
      busy.current = true;
      try {
        // 1) Full-screen intent: required for the screen to wake up. Ask every launch until allowed.
        if (!askedFsi.current && !canUseFullScreenIntent()) {
          askedFsi.current = true;
          appAlert({
            title: "Allow full-screen calls",
            message:
              "Calls from your rider can't wake your screen or show on the lock screen. Turn on \"Full screen notifications\" for Pickars so you never miss your rider's call.",
            buttons: [
              { text: "Later", style: "cancel" },
              { text: "Open settings", onPress: () => openFullScreenIntentSettings() },
            ],
          });
          return; // one prompt at a time
        }

        // 2) Battery optimisation / manufacturer auto-start.
        const api = notifee();
        if (askedBattery.current || !api) return;
        const last = Number((await AsyncStorage.getItem(BATTERY_ASKED_AT_KEY).catch(() => null)) || 0);
        if (Date.now() - last < BATTERY_REASK_MS) return;
        const [optimised, pm] = await Promise.all([
          api.isBatteryOptimizationEnabled().catch(() => false),
          api.getPowerManagerInfo().catch(() => null),
        ]);
        const hasOemScreen = !!pm?.activity;
        if (!optimised && !hasOemScreen) return;
        askedBattery.current = true;
        await AsyncStorage.setItem(BATTERY_ASKED_AT_KEY, String(Date.now())).catch(() => undefined);
        appAlert({
          title: "Keep calls working when the app is closed",
          message: optimised
            ? "Your phone may stop Pickars in the background, so calls from your rider won't ring. Choose \"Don't optimise\" / \"Unrestricted\" for Pickars."
            : `On ${pm?.manufacturer ?? "this phone"}, allow Pickars to auto-start / run in the background so calls from your rider ring when the app is closed.`,
          buttons: [
            { text: "Later", style: "cancel" },
            {
              text: "Open settings",
              onPress: () => {
                if (optimised) api.openBatteryOptimizationSettings().catch(() => undefined);
                else api.openPowerManagerSettings().catch(() => undefined);
              },
            },
          ],
        });
      } finally {
        busy.current = false;
      }
    };

    const t = setTimeout(check, 2500); // after the home screen settles
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [isAuthenticated]);

  return null;
}
