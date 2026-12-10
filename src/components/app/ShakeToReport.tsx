/**
 * Global "Report a bug" host (root layout).
 *  - Records screen changes as breadcrumbs.
 *  - Double shake (signed in, setting on) → screenshot of the current screen,
 *    then the Report a Bug sheet with the screenshot attached (switch to
 *    remove it). The detector pauses while the sheet is open and cools down
 *    after each trigger.
 *  - "Report a bug" in Settings → Help opens the same sheet without shaking.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "expo-router";
import { BugReportSheet } from "@/components/support/BugReportSheet";
import { addNavBreadcrumb } from "@/services/diagnostics/breadcrumbs";
import { onBugReportRequest } from "@/services/diagnostics/bugReportBus";
import { captureCurrentScreen } from "@/services/diagnostics/captureScreen";
import { useShakeToReportSetting } from "@/services/diagnostics/shakePrefs";
import { useDoubleShake } from "@/services/diagnostics/useDoubleShake";
import { getAuthToken } from "@/services/storage/authStorage";
import { isTokenUsable } from "@/utils/jwt";

/** Firm double shake; low enough for a normal shake, above walking jolts. */
const CUSTOMER_SHAKE_THRESHOLD = 1.8;

const signedIn = async () => {
  try {
    const token = await getAuthToken();
    return !!token && isTokenUsable(token);
  } catch {
    return false;
  }
};

export function ShakeToReport() {
  const pathname = usePathname();

  const path = useRef(pathname);
  const [enabled, setEnabled] = useShakeToReportSetting();
  const [open, setOpen] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [fromShake, setFromShake] = useState(true);
  const [screen, setScreen] = useState("");
  const opening = useRef(false);
  const isOpen = useRef(false);
  isOpen.current = open;

  useEffect(() => {
    path.current = pathname;
    if (pathname) addNavBreadcrumb(pathname);
  }, [pathname]);

  const openReport = useCallback(async (source: "shake" | "manual") => {
    if (opening.current || isOpen.current) return;
    opening.current = true;
    try {
      if (!(await signedIn())) return; // reports go to the signed-in account's support inbox
      const uri = await captureCurrentScreen(); // taken BEFORE the sheet covers the screen
      setScreen(path.current || "");
      setShot(uri);
      setFromShake(source === "shake");
      setOpen(true);
    } finally {
      opening.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => onBugReportRequest(() => void openReport("manual")), [openReport]);

  useDoubleShake({ enabled: enabled && !open, threshold: CUSTOMER_SHAKE_THRESHOLD, cooldownMs: 6000, onDoubleShake: () => void openReport("shake") });

  return (
    <BugReportSheet
      visible={open}
      onClose={() => setOpen(false)}
      screen={screen}
      screenshotUri={shot}
      attachByDefault={fromShake}
      app="customer"
      onTurnOff={
        fromShake
          ? () => {
              setEnabled(false);
              setOpen(false);
            }
          : undefined
      }
    />
  );
}
