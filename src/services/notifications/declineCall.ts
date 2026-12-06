/** Declines a ringing call over REST — works from a headless background task. */
import { notificationAppConfig } from "./appConfig";

export const declineCallViaApi = async (callId: string): Promise<boolean> => {
  try {
    const token = await notificationAppConfig.getToken();
    if (!token) return false;
    const res = await fetch(`${notificationAppConfig.baseUrl()}/api/v1/calls/${encodeURIComponent(callId)}/decline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    return res.ok || res.status === 409; // 409 = already ended: nothing left to decline
  } catch {
    return false;
  }
};
