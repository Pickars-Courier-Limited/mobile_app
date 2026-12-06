import { useEffect } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { useAppDispatch } from "@/store/hooks";
import { patchUserProfile } from "@/store/slices/user";
import { walletApi } from "@/services/api/rewards.api";
import { extractPushData } from "@/services/notifications/payload";
import { getAuthToken } from "@/services/storage/authStorage";
import { isTokenUsable } from "@/utils/jwt";

/**
 * Keeps the Pickars Coins balance in Redux fresh, so the sidebar card and
 * Settings update live: on launch, when the app returns to the foreground,
 * and when a bonus / voucher / ride-completed / payment push arrives.
 */
export const refreshWalletBalance = async (dispatch: ReturnType<typeof useAppDispatch>) => {
  try {
    const token = await getAuthToken();
    if (!token || !isTokenUsable(token)) return;
    const r = await walletApi.get();
    dispatch(patchUserProfile({ walletBalance: r.balance }));
  } catch {
    /* offline — keep the last known balance */
  }
};

export function WalletSync() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    refreshWalletBalance(dispatch);
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") refreshWalletBalance(dispatch);
    });
    const push = Notifications.addNotificationReceivedListener((n) => {
      const d = extractPushData(n);
      const status = String(d.status ?? "");
      if (d.type === "wallet_bonus" || d.type === "voucher" || d.type === "payment_status" || (d.type === "ride_status" && /complet/i.test(status))) {
        // Small delay: the server credits the ride reward right after it sends "completed".
        setTimeout(() => refreshWalletBalance(dispatch), 1500);
      }
    });
    return () => {
      app.remove();
      push.remove();
    };
  }, [dispatch]);

  return null;
}
