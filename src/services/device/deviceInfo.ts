/**
 * Stable device id + descriptive device details.
 *
 *  - getDeviceId(): random id created once and kept in SecureStore (survives
 *    app updates; a reinstall gets a new one). Sent as `X-Device-Id` so the
 *    server can rate-limit sign-in / OTP per device.
 *  - getDeviceInfo(): brand, model, OS, app version/build, network type,
 *    locale and timezone — sent on sign in and app open (admin analytics) and
 *    attached to bug reports. Nothing personal (no IP, location, contacts).
 */
import * as SecureStore from "expo-secure-store";
import * as Device from "expo-device";
import Constants from "expo-constants";
import NetInfo from "@react-native-community/netinfo";
import { Platform } from "react-native";

const KEY = "pickars.deviceId.v1";
let cachedId: string | null = null;
let pending: Promise<string> | null = null;

const randomId = () => {
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${Platform.OS === "ios" ? "i" : "a"}-${Date.now().toString(36)}-${hex(20)}`;
};

export const getDeviceId = (): Promise<string> => {
  if (cachedId) return Promise.resolve(cachedId);
  if (pending) return pending;
  pending = (async () => {
    try {
      const saved = await SecureStore.getItemAsync(KEY);
      if (saved && /^[A-Za-z0-9._:-]{8,128}$/.test(saved)) return (cachedId = saved);
      const id = randomId();
      await SecureStore.setItemAsync(KEY, id);
      return (cachedId = id);
    } catch {
      return (cachedId = cachedId || randomId()); // storage unavailable: per-session id
    } finally {
      pending = null;
    }
  })();
  return pending;
};

export type DeviceInfo = {
  deviceId: string;
  brand?: string;
  manufacturer?: string;
  modelName?: string;
  osName?: string;
  osVersion?: string;
  appVersion?: string;
  buildNumber?: string;
  networkType?: string;
  locale?: string;
  timezone?: string;
};

export const appVersion = (): string => Constants.expoConfig?.version ?? "0.0.0";
export const buildNumber = (): string | undefined => {
  const cfg: any = Constants.expoConfig;
  const b = Platform.OS === "ios" ? cfg?.ios?.buildNumber : cfg?.android?.versionCode;
  return b != null ? String(b) : undefined;
};

export const networkType = async (): Promise<string | undefined> => {
  try {
    const s: any = await NetInfo.fetch();
    if (!s?.isConnected) return "none";
    if (s.type === "cellular") return s.details?.cellularGeneration || "cellular"; // 2g/3g/4g/5g
    return s.type || "unknown";
  } catch {
    return undefined;
  }
};

export const localeAndTimezone = () => {
  try {
    const o = Intl.DateTimeFormat().resolvedOptions();
    return { locale: o.locale, timezone: o.timeZone };
  } catch {
    return { locale: undefined, timezone: undefined };
  }
};

export const getDeviceInfo = async (): Promise<DeviceInfo> => {
  const { locale, timezone } = localeAndTimezone();
  return {
    deviceId: await getDeviceId(),
    brand: Device.brand ?? undefined,
    manufacturer: Device.manufacturer ?? undefined,
    modelName: Device.modelName ?? undefined,
    osName: Device.osName ?? Platform.OS,
    osVersion: Device.osVersion ?? String(Platform.Version),
    appVersion: appVersion(),
    buildNumber: buildNumber(),
    networkType: await networkType(),
    locale,
    timezone,
  };
};

/** Same as getDeviceInfo() but never throws (used in request bodies). */
export const safeDeviceInfo = async (): Promise<DeviceInfo | undefined> => {
  try {
    return await getDeviceInfo();
  } catch {
    return undefined;
  }
};
