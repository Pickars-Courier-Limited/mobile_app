import httpClient from "./httpClient";
import { ENDPOINTS } from "./endpoints";
import type {
  BookingResponse,
  PriceResponse,
  RateRiderPayload,
  Ride,
  RidesResponse,
  Vehicle,
} from "@/store/slices/rides/rides.types";

export const ridesApi = {
  book: (body: unknown) =>
    httpClient.post<BookingResponse>(ENDPOINTS.rides.book, body).then((r) => r.data),
  getVehicles: () => httpClient.get<Vehicle[]>(ENDPOINTS.rides.vehicles).then((r) => r.data),
  calculatePrice: (body: unknown) =>
    httpClient.post<PriceResponse>(ENDPOINTS.rides.calculatePrice, body).then((r) => r.data),
  getOngoing: () => httpClient.get<RidesResponse>(ENDPOINTS.rides.ongoing).then((r) => r.data),
  getCustomerRides: () =>
    httpClient.get<RidesResponse>(ENDPOINTS.rides.customerRides).then((r) => r.data),
  getById: (id: string) => httpClient.get<Ride>(ENDPOINTS.rides.byId(id)).then((r) => r.data),
  cancel: (rideId: string) =>
    httpClient.put(ENDPOINTS.rides.quickCancel(rideId), {}).then((r) => r.data),
  /** The ride's 4-digit Delivery PIN — only the sender can read it. */
  deliveryPin: (rideId: string) =>
    httpClient
      .get<{ deliveryPin: { required: boolean; code: string | null; verified: boolean; bypassed?: boolean } }>(`/api/ride/${rideId}/delivery-pin`)
      .then((r) => r.data.deliveryPin),
  /** Public live-tracking link (pickars.com/track/<token>) for sharing. */
  trackingLink: (rideId: string) =>
    httpClient.post<{ token: string; url: string }>(`/api/ride/${rideId}/tracking-link`).then((r) => r.data),
  rateRider: ({ riderId, rating, rideId }: RateRiderPayload) =>
    httpClient.post(ENDPOINTS.rides.rateRider(riderId), { rating, rideId }).then((r) => r.data),
};
