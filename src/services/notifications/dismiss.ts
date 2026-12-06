/** Removes OS notifications (e.g. a ringing call) that are no longer relevant. */
import * as Notifications from "expo-notifications";
import type { PushData } from "./constants";

const dataOf = (n: Notifications.Notification): PushData =>
  ((n.request.content.data as PushData) ?? {}) as PushData;

/** Dismisses every presented notification for this call (ringing + duplicates). */
export const dismissCallNotifications = async (callId: string, types: string[] = ["incoming_call"]) => {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      presented
        .filter((n) => {
          const d = dataOf(n);
          return d.callId === callId && (!d.type || types.includes(d.type));
        })
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier))
    );
  } catch (err) {
    console.warn("[notifications] dismiss failed:", (err as Error)?.message);
  }
};

/** Dismisses ringing-call notifications whose ring window has passed (stale after a crash/kill). */
export const dismissExpiredCallNotifications = async () => {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const now = Date.now();
    await Promise.all(
      presented
        .filter((n) => {
          const d = dataOf(n);
          return d.type === "incoming_call" && typeof d.expiresAt === "number" && d.expiresAt < now;
        })
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier))
    );
  } catch {}
};

/** Dismisses message notifications for a chat the user just opened. */
export const dismissChatNotifications = async (rideId: string) => {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      presented
        .filter((n) => {
          const d = dataOf(n);
          return d.type === "ride_chat" && d.rideId === rideId;
        })
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier))
    );
  } catch {}
};
