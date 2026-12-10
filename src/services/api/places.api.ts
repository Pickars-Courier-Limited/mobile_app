import httpClient from "./httpClient";

/** A place from the customer's own past rides (server: services/account/savedPlaces). */
export type SavedPlace = {
  key: string;
  address: string;
  label: string | null;
  latitude: number;
  longitude: number;
  pickupCount: number;
  dropoffCount: number;
  deliveryCount: number;
  lastUsedAt: string | null;
  lastPickupAt: string | null;
  lastDropoffAt: string | null;
  pinned: boolean;
  /** Last receiver typed for this drop-off (the customer's own data). */
  receiver: { name: string; phone: string } | null;
  /** Last contact typed for this place as a pickup (multi-pickup orders). */
  sender?: { name: string; phone: string } | null;
};

export const placesApi = {
  list: () => httpClient.get<{ places: SavedPlace[] }>("/api/v1/account/places").then((r) => r.data.places),
  update: (key: string, patch: { label?: string | null; pinned?: boolean }) =>
    httpClient.patch<{ place: SavedPlace | null }>(`/api/v1/account/places/${key}`, patch).then((r) => r.data.place),
  remove: (key: string) => httpClient.delete<{ removed: boolean }>(`/api/v1/account/places/${key}`).then((r) => r.data),
};

/** Name shown for a place: the customer's label, else the first part of the address. */
export const placeTitle = (p: SavedPlace) => p.label || p.address.split(",")[0]?.trim() || p.address;
/** Rest of the address under the title. */
export const placeSubtitle = (p: SavedPlace) => (p.label ? p.address : p.address.split(",").slice(1).join(",").trim());
