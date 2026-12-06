/**
 * App-specific hooks for the shared notification layer (customer app).
 * The driver app ships the same notification modules with its own version
 * of this file.
 */
import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";

export const notificationAppConfig = {
  role: "customer" as const,
  baseUrl: () => BaseUrl,
  /** Bearer token, readable from a headless background task. */
  getToken: () => getAuthToken(),
};
