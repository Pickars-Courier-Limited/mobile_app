import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { accountApi } from "@/services/api/rewards.api";
import { getAuthToken } from "@/services/storage/authStorage";
import { isTokenUsable } from "@/utils/jwt";

/**
 * Counts an "app open" on launch and each time the app comes back to the
 * foreground after at least a minute away (quick app switches don't count).
 * Only signed-in users are counted.
 */
const MIN_AWAY_MS = 60_000;

export function AppOpenTracker() {
  const backgroundedAt = useRef<number | null>(null);

  useEffect(() => {
    const log = async () => {
      try {
        const token = await getAuthToken();
        if (!token || !isTokenUsable(token)) return;
        await accountApi.appOpen();
      } catch {
        /* analytics only — never bother the user */
      }
    };
    log();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") backgroundedAt.current = Date.now();
      if (s === "active" && backgroundedAt.current && Date.now() - backgroundedAt.current >= MIN_AWAY_MS) log();
      if (s === "active") backgroundedAt.current = null;
    });
    return () => sub.remove();
  }, []);

  return null;
}
