import type { PushData } from "./constants";

const parse = (v: unknown): Record<string, unknown> | null => {
  if (!v) return null;
  if (typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string") {
    try {
      const o = JSON.parse(v);
      return o && typeof o === "object" ? o : null;
    } catch {
      return null;
    }
  }
  return null;
};

/**
 * Extracts our `data` object from any payload shape expo-notifications hands
 * us: Notification content data, Android `dataString`, iOS `body`, or raw.
 */
export const extractPushData = (raw: any): PushData => {
  if (!raw) return {};
  const content = raw?.request?.content?.data ?? raw?.notification?.request?.content?.data;
  if (content && typeof content === "object") return content as PushData;
  const d = raw.data ?? raw;
  return (parse(d?.dataString) ?? parse(d?.body) ?? parse(d?.data) ?? (typeof d === "object" ? d : {})) as PushData;
};
