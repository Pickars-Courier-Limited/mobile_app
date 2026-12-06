/**
 * Validation for anything that arrives from OUTSIDE the app's own code:
 * push-notification payloads, deep links, navigation params and URLs we open.
 * Bad values become null/undefined instead of crashing a screen or opening
 * an unexpected app/website.
 */
import { Linking } from "react-native";

export const isObjectId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);

/** 24-hex Mongo id or null. */
export const safeId = (v: unknown): string | null => {
  const s = Array.isArray(v) ? v[0] : v;
  return isObjectId(s) ? s : null;
};

/** Opaque token-ish ids (call ids, message uuids). */
export const safeToken = (v: unknown, max = 64): string | null => {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" && /^[A-Za-z0-9_.:-]{1,}$/.test(s) && s.length <= max ? s : null;
};

/** Short display text (names, labels). */
export const safeText = (v: unknown, max = 80): string | null => {
  const s = Array.isArray(v) ? v[0] : v;
  if (typeof s !== "string" && typeof s !== "number") return null;
  const t = String(s).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return t ? t.slice(0, max) : null;
};

/** Phone numbers: digits with an optional leading +, 7–15 digits. */
export const safePhone = (v: unknown): string | null => {
  const s = safeText(v, 24);
  if (!s) return null;
  const cleaned = s.replace(/[\s()-]/g, "");
  return /^\+?\d{7,15}$/.test(cleaned) ? cleaned : null;
};

/** Images / links we load: https only. */
export const safeHttpsUrl = (v: unknown): string | null => {
  const s = safeText(v, 2000);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};

const TRUSTED_WEB_HOSTS = ["pickars.com", "www.pickars.com", "paystack.com", "checkout.paystack.com", "paystack.co", "apps.apple.com", "play.google.com", "wa.me", "api.whatsapp.com", "maps.google.com", "www.google.com", "instagram.com", "www.instagram.com", "x.com", "twitter.com", "facebook.com", "www.facebook.com", "linkedin.com", "www.linkedin.com"];

/**
 * Opens an external link only if it's tel:/mailto:/sms: with a valid target,
 * or https:// on a trusted host (stops open-redirect / phishing links that
 * arrive through data we don't control).
 */
export const openExternal = async (raw: unknown): Promise<boolean> => {
  const s = safeText(raw, 2000);
  if (!s) return false;
  let url: string | null = null;
  if (/^tel:/i.test(s)) url = safePhone(s.slice(4)) ? `tel:${safePhone(s.slice(4))}` : null;
  else if (/^sms:/i.test(s)) url = safePhone(s.slice(4)) ? `sms:${safePhone(s.slice(4))}` : null;
  else if (/^mailto:/i.test(s)) url = /^mailto:[^@\s]+@[^@\s]+\.[^@\s]+(\?.*)?$/i.test(s) ? s : null;
  else {
    const https = safeHttpsUrl(s);
    if (https) {
      const host = new URL(https).hostname.toLowerCase();
      if (TRUSTED_WEB_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) url = https;
    }
  }
  if (!url) {
    console.warn("[safeParams] blocked external link");
    return false;
  }
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
};
