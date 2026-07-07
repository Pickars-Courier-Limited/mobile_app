// axiosInstance.ts
import axios from "axios";
import { BaseUrl } from "./baseurl";
import { getAuthToken, removeAuthToken } from "./authStorage";

const axiosInstance = axios.create({
  baseURL: BaseUrl,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15 * 60 * 1000, // 15 minutes in milliseconds
});

// Request Interceptor - Add Token
axiosInstance.interceptors.request.use(
  async (config) => {
    try {
      const token = await getAuthToken();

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

// Response Interceptor - Handle Auth Errors
axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    const isUserNotFound = error.response?.data?.message?.includes("User not found");
    const isUnauthorized = error.response?.status === 401;

    if ((isUnauthorized || isUserNotFound) && !originalRequest?._retry) {
      console.log("🚨 Auto-Logout: Invalid session");

      try {
        await removeAuthToken();
        console.log("✅ Auth data cleared successfully");
      } catch (clearError) {
        console.error("Error clearing auth data:", clearError);
      }
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;