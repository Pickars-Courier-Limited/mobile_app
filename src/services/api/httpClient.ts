import axios from "axios";
import { BaseUrl } from "@/config/env";
import { getAuthToken, removeAuthToken } from "@/services/storage/authStorage";
import { isTokenUsable } from "@/utils/jwt";
import { getDeviceId } from "@/services/device/deviceInfo";
import { addApiFailure } from "@/services/diagnostics/breadcrumbs";
import { Platform } from "react-native";
import * as Device from "expo-device";
import Constants from "expo-constants";

/** Shown in Settings → Devices ("Ibeneme's iPhone · iPhone 16 Pro"). ASCII only: headers can't carry emoji. */
const ascii = (v: string | null | undefined) => (v ? v.replace(/[^\x20-\x7E]/g, "").trim().slice(0, 80) : "");
const DEVICE_HEADERS: Record<string, string> = Object.fromEntries(
  Object.entries({
    "X-Device-Platform": Platform.OS,
    "X-Device-Name": ascii(Device.deviceName),
    "X-Device-Model": ascii(Device.modelName),
    "X-App-Version": ascii(Constants.expoConfig?.version),
  }).filter(([, v]) => !!v)
);

/** Stable per-install id: the server rate-limits sign in / OTP per device. */
const withDeviceId = async (config: any) => {
  try {
    const id = await getDeviceId();
    if (id && config.headers) config.headers["X-Device-Id"] = id;
    if (config.headers) for (const [k, v] of Object.entries(DEVICE_HEADERS)) config.headers[k] = v;
  } catch {
    /* header is optional */
  }
  return config;
};

/** Failed calls → bug-report breadcrumbs (method + path + status only). */
const recordFailure = (error: any) => {
  if (!axios.isCancel(error)) {
    const cfg = error?.config || {};
    addApiFailure(cfg.method, `${cfg.url || ""}`, error?.response?.status ?? 0);
  }
  return Promise.reject(error);
};

/**
 * Unauthenticated client for public endpoints (login, register, OTP).
 * Has no auth interceptors, so a failed login never triggers auto-logout.
 */
export const publicClient = axios.create({
  baseURL: BaseUrl,
  headers: { "Content-Type": "application/json" },
});
publicClient.interceptors.request.use(withDeviceId);
publicClient.interceptors.response.use((r) => r, recordFailure);

/** Authenticated client: attaches the bearer token and auto-logs-out on 401. */
const httpClient = axios.create({
  baseURL: BaseUrl,
  headers: { "Content-Type": "application/json" },
  timeout: 15 * 60 * 1000,
});

httpClient.interceptors.request.use(
  async (config) => {
    try {
      const token = await getAuthToken();
      if (token && !isTokenUsable(token)) {
        // Expired/malformed token: end the session instead of sending a doomed request.
        await removeAuthToken();
        return Promise.reject(new axios.CanceledError("Session expired"));
      }
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error: any) {
      if (error?.message?.includes("Native module is null")) {
        console.warn("⚠️ Storage not ready yet in interceptor");
      } else {
        console.error("Interceptor storage error:", error);
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

httpClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isUserNotFound = error.response?.data?.message?.includes("User not found");
    const isUnauthorized = error.response?.status === 401;
    if (error.response?.data?.code === "ACCOUNT_SUSPENDED") {
      try {
        await removeAuthToken();
      } catch {}
      try {
        require("@/components/modals/AppAlert").showAlert("Account suspended", error.response.data.message);
      } catch {}
      return Promise.reject(error);
    }

    if ((isUnauthorized || isUserNotFound) && !originalRequest?._retry) {
      console.log("🚨 Auto-Logout: Invalid session");
      try {
        await removeAuthToken();
      } catch (clearError) {
        console.error("Error clearing auth data:", clearError);
      }
    }
    return Promise.reject(error);
  }
);

httpClient.interceptors.request.use(withDeviceId);
httpClient.interceptors.response.use((r) => r, recordFailure);

export default httpClient;
