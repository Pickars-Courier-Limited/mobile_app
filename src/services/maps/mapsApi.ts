/**
 * Google Maps web services (Geocoding, Directions) through the Pickars server.
 *
 * The app ships NO Google key for these APIs: requests go to
 * `${BaseUrl}/api/v1/places/<path>` and the server adds its own key
 * (GOOGLE_MAPS_API_KEY). Places Autocomplete uses the same proxy — see
 * services/places/placesRoute.ts. Only the native map tiles (react-native-maps)
 * still need the platform key in app.json; that one is identified by the app's
 * bundle id / signing certificate, so restrict it to the Maps SDKs.
 */
import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";

type MapsPath = "geocode/json" | "directions/json";

export async function mapsApiGet<T = any>(path: MapsPath, params: Record<string, string>, timeoutMs = 10000): Promise<T & { status: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const token = await getAuthToken().catch(() => null);
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${BaseUrl.replace(/\/+$/, "")}/api/v1/places/${path}?${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    });
    if (!res.ok) return { status: `HTTP_${res.status}` } as any;
    return (await res.json()) as any;
  } catch {
    return { status: "NETWORK_ERROR" } as any;
  } finally {
    clearTimeout(timer);
  }
}

/** Address for a coordinate (via the server). */
export async function reverseGeocode(latitude: number, longitude: number): Promise<string | null> {
  const data = await mapsApiGet<{ results?: { formatted_address?: string }[] }>("geocode/json", { latlng: `${latitude},${longitude}` });
  return data.status === "OK" ? data.results?.[0]?.formatted_address ?? null : null;
}

/** Driving route polyline (encoded) between two points (via the server). */
export async function fetchDirectionsPolyline(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number }
): Promise<{ status: string; points: string | null }> {
  const data = await mapsApiGet<{ routes?: { overview_polyline?: { points?: string } }[] }>("directions/json", {
    origin: `${origin.latitude},${origin.longitude}`,
    destination: `${destination.latitude},${destination.longitude}`,
    mode: "driving",
  });
  return { status: data.status, points: data.status === "OK" ? data.routes?.[0]?.overview_polyline?.points ?? null : null };
}
