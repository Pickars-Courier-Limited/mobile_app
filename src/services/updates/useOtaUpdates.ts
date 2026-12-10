/**
 * Over-the-air (EAS Update) handling.
 *
 *  - At launch: check → download → reload straight away if it's ready within
 *    a few seconds (the customer hasn't started doing anything yet).
 *  - Slower downloads are NOT applied mid-session: they're applied the next
 *    time the app comes back after ≥ 5 min in the background, or on the next
 *    launch (expo-updates loads the downloaded update automatically).
 *  - Back in the foreground after 30 min+: check again in the background.
 *
 * Updates only reach builds with the same runtime version (app.json
 * "runtimeVersion": { "policy": "appVersion" } → the app version, e.g. 32.0.0).
 * JS/asset changes → `npm run ota -- "message"`; native changes (new native
 * module, permissions, app.json plugins) → new store build with a new version.
 */
import { useEffect } from "react";
import { AppState } from "react-native";
import * as Updates from "expo-updates";

const APPLY_AT_LAUNCH_WITHIN_MS = 8_000;
const RECHECK_AFTER_MS = 30 * 60 * 1000;
const APPLY_AFTER_BACKGROUND_MS = 5 * 60 * 1000;

export function useOtaUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;

    const launchedAt = Date.now();
    let pending = false;
    let checking = false;
    let lastCheck = 0;
    let backgroundAt = 0;

    const check = async (atLaunch: boolean) => {
      if (checking) return;
      checking = true;
      lastCheck = Date.now();
      try {
        const res = await Updates.checkForUpdateAsync();
        if (res.isAvailable) {
          const fetched = await Updates.fetchUpdateAsync();
          if (fetched.isNew) pending = true;
        }
        if (pending && atLaunch && Date.now() - launchedAt <= APPLY_AT_LAUNCH_WITHIN_MS) {
          await Updates.reloadAsync();
        }
      } catch (e: any) {
        // No network / no update server: try again later; never crash the app.
        console.log("[OTA] update check failed:", e?.message ?? e);
      } finally {
        checking = false;
      }
    };

    check(true);

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") backgroundAt = Date.now();
      if (state !== "active") return;
      const wasAwayLong = backgroundAt > 0 && Date.now() - backgroundAt >= APPLY_AFTER_BACKGROUND_MS;
      if (pending && wasAwayLong) {
        Updates.reloadAsync().catch(() => undefined);
        return;
      }
      if (Date.now() - lastCheck >= RECHECK_AFTER_MS) check(false);
    });
    return () => sub.remove();
  }, []);
}

/** "32.0.0 · update 1a2b3c4d" — handy on a settings / about screen. */
export const appBuildLabel = (version?: string) => {
  const id = Updates.updateId ? ` · update ${Updates.updateId.slice(0, 8)}` : Updates.isEmbeddedLaunch ? " · built-in" : "";
  return `${version ?? ""}${id}`;
};
