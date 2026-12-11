import httpClient from "./httpClient";
import type { InAppCallSwitches } from "@/services/calls/inAppCallSettings";

type AdminSettings = {
  inAppCalls: InAppCallSwitches;
  canToggleInAppCalls: boolean;
  /** Customers can book deliveries through the Pickars WhatsApp bot. */
  whatsappBooking?: { enabled: boolean };
  canToggleWhatsAppBooking?: boolean;
  /** Dispatch open (GET /api/v1/notification/what-is-the-status → { active }). */
  dispatcher?: { active: boolean };
  canToggleDispatcher?: boolean;
  /** Drivers must upload a parcel photo before "Start Ride". */
  pickupPhoto?: { required: boolean };
  canTogglePickupPhoto?: boolean;
  /** Admin override: drivers may complete Delivery-PIN rides without the PIN. */
  deliveryPin?: { bypass: boolean };
  canToggleDeliveryPinBypass?: boolean;
  /** Surge pricing (× multiplier on every fare) — applied to new quotes and bookings. */
  surge?: { active: boolean; multiplier?: number };
  canToggleSurge?: boolean;
  /** Customers see riders' star ratings. */
  driverRatings?: { visible: boolean };
  canToggleDriverRatings?: boolean;
};

export const appSettingsApi = {
  getAdmin: () => httpClient.get<AdminSettings>("/api/v1/app-settings/admin").then((r) => r.data),
  setInAppCalls: (patch: Partial<InAppCallSwitches>) =>
    httpClient
      .put<{ inAppCalls: InAppCallSwitches }>("/api/v1/app-settings/in-app-calls", patch)
      .then((r) => r.data),
  setPickupPhotoRequired: (required: boolean) =>
    httpClient
      .put<{ pickupPhoto: { required: boolean } }>("/api/v1/app-settings/pickup-photo", { required })
      .then((r) => r.data),
  setDeliveryPinBypass: (allowed: boolean) =>
    httpClient
      .put<{ deliveryPin: { bypass: boolean } }>("/api/v1/app-settings/delivery-pin-bypass", { allowed })
      .then((r) => r.data),
  setSurgePricing: (active: boolean) =>
    httpClient
      .put<{ surge: { active: boolean; multiplier?: number } }>("/api/v1/app-settings/surge", { active })
      .then((r) => r.data),
  setDriverRatingsVisible: (visible: boolean) =>
    httpClient
      .put<{ driverRatings: { visible: boolean } }>("/api/v1/app-settings/driver-ratings", { visible })
      .then((r) => r.data),
  setDispatcher: (active: boolean) =>
    httpClient
      .put<{ dispatcher: { active: boolean } }>("/api/v1/app-settings/dispatcher", { active })
      .then((r) => r.data),
  setWhatsAppBooking: (enabled: boolean) =>
    httpClient
      .put<{ whatsappBooking: { enabled: boolean } }>("/api/v1/app-settings/whatsapp-booking", { enabled })
      .then((r) => r.data),
};
