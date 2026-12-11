/**
 * Expo push setup.
 *  - registerDeviceAnonymously(): on app launch, before login — asks permission,
 *    gets the Expo token and registers it so the device can get promotions.
 *  - linkDeviceToUser(): after login — attaches the same token to the user.
 *  - unlinkDevice(): on logout — detaches it (the device stays registered).
 * The token is kept in SecureStore so logout's storage wipe doesn't lose it.
 */
import { getApnsFields, isNewNativeToken } from "@/services/notifications/nativeApnsToken";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import httpClient, { publicClient } from "@/services/api/httpClient";
import { ENDPOINTS } from "@/services/api/endpoints";

const PUSH_TOKEN_KEY = "pr_expoPushToken";


let tokenPromise: Promise<string | null> | null = null;

const fetchExpoPushToken = async (): Promise<string | null> => {
  // The iOS Simulator can't get a push token; Android emulators with Google
  // Play services can (calls ring on them like on a phone).
  if (!Device.isDevice && Platform.OS === "ios") {
    console.log("ℹ️ Push notifications need a physical device.");
    return null;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF231F7C",
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== "granted") {
    console.log("🔕 Push permission not granted.");
    return null;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await SecureStore.setItemAsync(PUSH_TOKEN_KEY, data, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  return data;
};

/** Returns the Expo push token, requesting permission once per app run. */
export const getExpoPushToken = (): Promise<string | null> => {
  if (!tokenPromise) {
    tokenPromise = fetchExpoPushToken().catch((err) => {
      console.warn("❌ Could not get Expo push token:", err?.message ?? err);
      tokenPromise = null;
      return null;
    });
  }
  return tokenPromise;
};

const storedToken = () => SecureStore.getItemAsync(PUSH_TOKEN_KEY).catch(() => null);

/** First launch / every launch: make sure this device is registered. */
export const registerDeviceAnonymously = async (): Promise<void> => {
  const token = await getExpoPushToken();
  if (!token) return;
  try {
    await publicClient.post(ENDPOINTS.push.registerDevice, { token, platform: Platform.OS, ...(await getApnsFields()) });
    console.log("📲 Device registered for push notifications");
  } catch (err: any) {
    console.warn("Push device registration failed:", err?.message);
  }
};

/**
 * After login (and on launch while logged in): link the device to the user.
 *
 * `claim` is true only at sign-in. It makes this phone the account's only
 * notified device; a launch or token refresh just keeps the token fresh and
 * never takes notifications back from the phone signed in on last.
 */
export const linkDeviceToUser = async ({ claim = false }: { claim?: boolean } = {}): Promise<void> => {
  const token = await getExpoPushToken();
  if (!token) return;
  try {
    await httpClient.post(ENDPOINTS.push.linkDevice, {
      token,
      platform: Platform.OS,
      claim,
      ...(await getApnsFields()),
    });
    console.log("🔗 Push device linked to user");
  } catch (err: any) {
    console.warn("Push device link failed:", err?.message);
  }
};

/** On logout: keep the device registered but stop sending it this user's pushes. */
export const unlinkDevice = async (): Promise<void> => {
  const token = await storedToken();
  if (!token) return;
  try {
    await publicClient.post(ENDPOINTS.push.unlinkDevice, { token });
  } catch (err: any) {
    console.warn("Push device unlink failed:", err?.message);
  }
};


/**
 * Re-registers whenever Expo rotates this device's push token
 * (reinstall, restore from backup, OS token refresh).
 */
export const onPushTokenRefresh = (handler: (token: string) => void) => {
  const sub = Notifications.addPushTokenListener(async (event) => {
    // Reading tokens fires this listener with the same token: ignore echoes,
    // act only on a real rotation (otherwise it loops forever).
    if (!isNewNativeToken(event?.data)) return;
    // The listener reports the native (FCM/APNs) token; ask Expo for the new Expo token.
    tokenPromise = null;
    const token = await getExpoPushToken();
    if (token) handler(token);
  });
  return () => sub.remove();
};
