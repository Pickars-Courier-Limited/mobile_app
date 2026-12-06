import type { EntityState } from "@reduxjs/toolkit";
import type { RequestStatus } from "../auth/auth.types";

export interface DeliveryDropoff {
  id: string;
  deliveryLatitude: number;
  deliveryLongitude: number;
  deliveryAddress: string;
  receiverName: string;
  receiverPhoneNumber: string;
  items: Array<{ itemName: string }>;
  price?: number;
}

export interface RideRiderSummary {
  firstName: string;
  lastName: string;
  plateNumber: string;
  phoneNumber: string;
  vehicleName: string;
  [key: string]: unknown;
}

export interface Ride {
  _id: string;
  trackingId: string;
  deliveryDropoff: DeliveryDropoff[];
  totalPrice?: number;
  discountedPrice?: number;
  pickup: {
    pickupLatitude: number;
    pickupLongitude: number;
    pickupAddress: string;
    choices?: unknown;
    totalDistanceInKm?: unknown;
  };
  rider?: RideRiderSummary;
  status: string;
  createdAt: string;
  customer?: any;
  paid?: any;
  [key: string]: unknown;
}

export type Vehicle = Record<string, unknown>;

export interface RidesResponse {
  rides: Ride[];
  message?: string;
}

export interface PriceResponse {
  distance: string;
  price: number;
  choices?: unknown;
  totalDistanceInKm?: unknown;
  rideHistory?: unknown;
  [key: string]: unknown;
}

export interface BookingResponse {
  success?: boolean;
  ride?: Ride;
  rideRequest?: Ride;
  message: string;
  [key: string]: unknown;
}

export interface CancelRideResponse {
  success?: boolean;
  message?: string;
  [key: string]: unknown;
}

export interface RateRiderPayload {
  riderId: string;
  rating: number;
  rideId: string;
}

/** Normalised ride cache (ids/entities via ridesAdapter) plus id lists into it. */
export interface RidesState extends EntityState<Ride, string> {
  allRideIds: string[];
  ongoingRideIds: string[];
  /** Ride currently being booked / tracked. */
  currentRideId: string | null;
  vehicles: Vehicle[];
  status: RequestStatus;
  error: string | null;
}
