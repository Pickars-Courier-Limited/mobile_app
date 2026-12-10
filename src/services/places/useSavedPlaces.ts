/**
 * Saved / frequent places for the Delivery Locations page and the booking
 * pickers. One shared in-memory copy (fast to show again; refreshed in the
 * background) — updates from any screen are visible everywhere.
 */
import { useCallback, useEffect, useState } from "react";
import { placesApi, type SavedPlace } from "@/services/api/places.api";

let cache: SavedPlace[] | null = null;
let loadedAt = 0;
let inflight: Promise<SavedPlace[]> | null = null;
const listeners = new Set<(p: SavedPlace[] | null) => void>();
const publish = (p: SavedPlace[] | null) => {
  cache = p;
  listeners.forEach((l) => l(p));
};

export const refreshSavedPlaces = async (): Promise<SavedPlace[]> => {
  if (inflight) return inflight;
  inflight = placesApi
    .list()
    .then((p) => {
      loadedAt = Date.now();
      publish(p);
      return p;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
};

/** Replace one place locally (after rename / pin) or drop it (after remove). */
export const patchSavedPlace = (key: string, next: SavedPlace | null) => {
  if (!cache) return;
  publish(next ? cache.map((p) => (p.key === key ? next : p)) : cache.filter((p) => p.key !== key));
};

export function useSavedPlaces({ maxAgeMs = 60_000 } = {}) {
  const [places, setPlaces] = useState<SavedPlace[] | null>(cache);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      await refreshSavedPlaces();
    } catch (e: any) {
      setError(e?.response?.data?.message || "Couldn't load your places.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    listeners.add(setPlaces);
    if (!cache || Date.now() - loadedAt > maxAgeMs) reload();
    else setLoading(false);
    return () => {
      listeners.delete(setPlaces);
    };
  }, [reload, maxAgeMs]);

  return { places, loading, error, reload };
}

/** Best places for a picker: pinned first, then by how often they were used for that role. */
export const placesFor = (places: SavedPlace[] | null, role: "pickup" | "dropoff", limit = 8): SavedPlace[] => {
  if (!places) return [];
  const count = (p: SavedPlace) => (role === "pickup" ? p.pickupCount : p.dropoffCount);
  const last = (p: SavedPlace) => new Date((role === "pickup" ? p.lastPickupAt : p.lastDropoffAt) || p.lastUsedAt || 0).getTime();
  return [...places]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || count(b) - count(a) || last(b) - last(a))
    .slice(0, limit);
};
