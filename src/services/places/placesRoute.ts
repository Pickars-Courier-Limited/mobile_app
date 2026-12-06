/**
 * Where Google Places requests go, and with which identification headers.
 *
 * Why Maps worked but Autocomplete didn't: the native Maps SDK identifies the
 * app to Google automatically (bundle id / package + signing cert), so a key
 * restricted to "iOS apps" / "Android apps" works for the map. Places
 * Autocomplete is a plain HTTPS call from JavaScript — without these headers
 * Google sees an unknown caller and answers REQUEST_DENIED.
 *
 * Strategy: call Google directly WITH the identification headers; if Google
 * still refuses (or the network call fails), switch to the Pickars server
 * proxy (/api/v1/places), which calls Google with the server's own key.
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";

export const GOOGLE_PLACES_BASE = "https://maps.googleapis.com/maps/api";

type Mode = "direct" | "proxy";
/**
 * Set EXPO_PUBLIC_PLACES_MODE=proxy (and GOOGLE_PLACES_API_KEY on the server)
 * to send ALL Places calls through the server from the first request. Then the
 * key shipped inside the app can be restricted to the Maps SDKs only, so a key
 * pulled out of the app binary can't be used to run up Places charges.
 */
let mode: Mode = process.env.EXPO_PUBLIC_PLACES_MODE === "proxy" ? "proxy" : "direct";
let token: string | null = null;

export const placesMode = (): Mode => mode;

export function switchPlacesToProxy(reason: string) {
  if (mode === "proxy") return false;
  mode = "proxy";
  console.warn(`[Places] direct Google request refused (${reason}) — using the Pickars server proxy from now on`);
  return true;
}

/** Load the auth token for proxy calls (proxy requires a signed-in user). */
export async function primePlacesAuth() {
  try {
    token = await getAuthToken();
  } catch {
    token = null;
  }
}

const cfg: any = Constants.expoConfig ?? {};
const iosBundle: string | undefined = cfg?.ios?.bundleIdentifier;
const androidPackage: string | undefined = cfg?.android?.package;
// SHA-1 of the Android signing certificate, without colons, e.g. "AB12…" —
// set `extra.androidCertSha1` in app.json (or EXPO_PUBLIC_ANDROID_CERT_SHA1).
const androidCert: string | undefined = (process.env.EXPO_PUBLIC_ANDROID_CERT_SHA1 || cfg?.extra?.androidCertSha1 || "")
  .replace(/:/g, "")
  .toUpperCase() || undefined;

export function placesBaseUrl(): string {
  return mode === "proxy" ? `${BaseUrl.replace(/\/+$/, "")}/api/v1/places` : GOOGLE_PLACES_BASE;
}

export function placesHeaders(): Record<string, string> {
  if (mode === "proxy") return token ? { Authorization: `Bearer ${token}` } : {};
  const h: Record<string, string> = {};
  if (Platform.OS === "ios" && iosBundle) h["X-Ios-Bundle-Identifier"] = iosBundle;
  if (Platform.OS === "android" && androidPackage) {
    h["X-Android-Package"] = androidPackage;
    if (androidCert) h["X-Android-Cert"] = androidCert;
  }
  return h;
}

/** Google statuses that mean "this caller isn't allowed" rather than "no match". */
export const isAuthRefusal = (status?: string) => status === "REQUEST_DENIED";
