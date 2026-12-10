/**
 * Where Google Places requests go: always the Pickars server proxy
 * (`/api/v1/places`), which adds the server's own Google key
 * (GOOGLE_MAPS_API_KEY). The app ships no Places / Geocoding / Directions key.
 *
 * Only the native map tiles (react-native-maps, app.json) still use a key in
 * the app; that key is identified by bundle id / signing certificate, so
 * restrict it to "Maps SDK for Android" + "Maps SDK for iOS".
 */
import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";

/** Kept for the autocomplete component's "default base URL" check. */
export const GOOGLE_PLACES_BASE = "https://maps.googleapis.com/maps/api";

type Mode = "proxy";
let token: string | null = null;

export const placesMode = (): Mode => "proxy";

/** No direct-to-Google fallback any more: everything already goes through the server. */
export function switchPlacesToProxy(_reason: string) {
  return false;
}

/** Load the auth token for proxy calls (the proxy requires a signed-in customer). */
export async function primePlacesAuth() {
  try {
    token = await getAuthToken();
  } catch {
    token = null;
  }
}

export function placesBaseUrl(): string {
  return `${BaseUrl.replace(/\/+$/, "")}/api/v1/places`;
}

export function placesHeaders(): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Google statuses that mean "this caller isn't allowed" rather than "no match". */
export const isAuthRefusal = (status?: string) => status === "REQUEST_DENIED";
