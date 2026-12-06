import axios from "axios";
import { BaseUrl } from "@/config/env";
import { getAuthToken, removeAuthToken } from "@/services/storage/authStorage";
import { isTokenUsable } from "@/utils/jwt";

/**
 * Unauthenticated client for public endpoints (login, register, OTP).
 * Has no auth interceptors, so a failed login never triggers auto-logout.
 */
export const publicClient = axios.create({
  baseURL: BaseUrl,
  headers: { "Content-Type": "application/json" },
});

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

export default httpClient;
