/**
 * Notification bootstrap — imported first thing at app start, so it also
 * runs when the OS launches the JS bundle headlessly for a background task.
 *
 *  1. Android channels (messages, ringing calls with ringtone, missed calls)
 *  2. "incoming_call" category with Accept / Decline buttons
 *  3. Foreground presentation rules (no duplicate alerts while the same
 *     chat or call is already on screen)
 *  4. Background task: stop ringing when the caller hangs up, handle
 *     Decline tapped on a notification while the app is backgrounded/killed
 */
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import {
  ACTION_ACCEPT_CALL,
  ACTION_DECLINE_CALL,
  BACKGROUND_NOTIFICATION_TASK,
  CATEGORY_INCOMING_CALL,
  CHANNELS,
  RINGTONE_SOUND,
} from "@/services/notifications/constants";
import { notificationState } from "@/services/notifications/notificationState";
import { dismissCallNotifications } from "@/services/notifications/dismiss";
import { extractPushData } from "@/services/notifications/payload";
import { declineCallViaApi } from "@/services/notifications/declineCall";
import {
  endNativeCall,
  initNativeCallUI,
  isAppActive,
  registerNativeCallBackgroundHandlers,
  showAndroidIncomingCall,
} from "@/services/calls/nativeCallUI";

// CallKit / PushKit listeners (iOS) and Notifee handlers (Android) must exist
// before the first event, including when a push launched the app headless.
registerNativeCallBackgroundHandlers();
initNativeCallUI();

// ---------------------------------------------------------------- 1. channels
// No `sound` key = the phone's default notification sound. (SDK 58 reads
// sound: "default" as a file named "default" and logs an error for it.)
if (Platform.OS === "android") {
  const ignore = () => undefined;
  Notifications.setNotificationChannelAsync(CHANNELS.default, {
    name: "General",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#FF231F7C",
  }).catch(ignore);
  Notifications.setNotificationChannelAsync(CHANNELS.messages, {
    name: "Ride messages",
    description: "Messages between you and your rider/customer",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  }).catch(ignore);
  Notifications.setNotificationChannelAsync(CHANNELS.incomingCalls, {
    name: "Incoming calls",
    description: "Rings for in-app calls from your rider/customer",
    importance: Notifications.AndroidImportance.MAX,
    sound: RINGTONE_SOUND,
    vibrationPattern: [0, 1000, 800, 1000, 800, 1000, 800, 1000],
    enableVibrate: true,
    bypassDnd: true, // only honoured if the user grants DND access to Pickars
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.NOTIFICATION_RINGTONE,
      contentType: Notifications.AndroidAudioContentType.SONIFICATION,
    },
  }).catch(ignore);
  Notifications.setNotificationChannelAsync(CHANNELS.missedCalls, {
    name: "Missed calls",
    importance: Notifications.AndroidImportance.HIGH,
  }).catch(ignore);
}

// ------------------------------------------------------------- 2. categories
Notifications.setNotificationCategoryAsync(CATEGORY_INCOMING_CALL, [
  { identifier: ACTION_ACCEPT_CALL, buttonTitle: "Accept", options: { opensAppToForeground: true } },
  {
    identifier: ACTION_DECLINE_CALL,
    buttonTitle: "Decline",
    options: { opensAppToForeground: false, isDestructive: true },
  },
]).catch(() => undefined);

// ------------------------------------------------- 3. foreground presentation
const SHOW = {
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: true,
  shouldSetBadge: false,
  shouldShowAlert: true,
} as Notifications.NotificationBehavior;
const HIDE = {
  shouldShowBanner: false,
  shouldShowList: false,
  shouldPlaySound: false,
  shouldSetBadge: false,
  shouldShowAlert: false,
} as Notifications.NotificationBehavior;

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = extractPushData(notification);
    switch (data.type) {
      case "incoming_call":
        // The in-app call screen is already ringing (or the call expired).
        if (notificationState.isCallShownInApp(data.callId)) return HIDE;
        if (typeof data.expiresAt === "number" && data.expiresAt < Date.now()) return HIDE;
        return SHOW;
      case "call_ended":
        if (data.callId) dismissCallNotifications(data.callId);
        return HIDE;
      case "ride_chat":
        // Already looking at this conversation: the message appears live.
        return notificationState.isChatOpen(data.rideId) ? HIDE : SHOW;
      default:
        return SHOW;
    }
  },
});

// --------------------------------------------------------- 4. background task
TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, async ({ data, error }: any) => {
  if (error || !data) return Notifications.BackgroundNotificationTaskResult.NoData;
  try {
    // Android: action button tapped while the app is backgrounded / killed.
    if ("actionIdentifier" in data) {
      const pushData = extractPushData(data.notification ?? data);
      if (data.actionIdentifier === ACTION_DECLINE_CALL && pushData.callId) {
        await dismissCallNotifications(pushData.callId);
        await declineCallViaApi(pushData.callId);
      }
      return Notifications.BackgroundNotificationTaskResult.NewData;
    }

    const pushData = extractPushData(data);
    if (pushData.type === "call_ended" && pushData.callId) {
      // Caller hung up / someone answered elsewhere → stop ringing.
      await dismissCallNotifications(pushData.callId);
      await endNativeCall(pushData.callId, pushData.reason === "answered_elsewhere" ? "answered" : "missed");
      return Notifications.BackgroundNotificationTaskResult.NewData;
    }
    // Android data-only ring → full-screen call notification (lock screen too).
    // The app is not on screen, so the full-screen UI must show even if the
    // live socket already delivered this call to CallContext: in the
    // background CallContext does not ring, it relies on this UI.
    // (showAndroidIncomingCall ignores a call it is already showing.)
    if (pushData.type === "incoming_call" && pushData.callId && Platform.OS === "android" && !isAppActive()) {
      await showAndroidIncomingCall({
        callId: pushData.callId,
        callerName: pushData.callerName,
        rideId: pushData.rideId,
        expiresAt: pushData.expiresAt ? Number(pushData.expiresAt) : null,
        ringMs: pushData.ringMs ? Number(pushData.ringMs) : null,
      });
      return Notifications.BackgroundNotificationTaskResult.NewData;
    }
  } catch (err) {
    console.warn("[notifications] background task failed:", (err as Error)?.message);
    return Notifications.BackgroundNotificationTaskResult.Failed;
  }
  return Notifications.BackgroundNotificationTaskResult.NoData;
});

Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK).catch((err) =>
  console.warn("[notifications] could not register background task:", err?.message)
);
