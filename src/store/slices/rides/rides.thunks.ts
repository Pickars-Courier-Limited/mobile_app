import { createAsyncThunk } from "@reduxjs/toolkit";
import { ridesApi } from "@/services/api/rides.api";
import { getErrorMessage } from "@/services/api/errors";
import type {
  BookingResponse,
  CancelRideResponse,
  PriceResponse,
  RateRiderPayload,
  Ride,
  RidesResponse,
  Vehicle,
} from "./rides.types";

type RideThunkConfig = { rejectValue: string };

export const bookRide = createAsyncThunk<BookingResponse, unknown, RideThunkConfig>(
  "ride/bookRide",
  async (rideDetails, { rejectWithValue }) => {
    try {
      return await ridesApi.book(rideDetails);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to book ride"));
    }
  }
);

export const getAllVehicles = createAsyncThunk<Vehicle[], void, RideThunkConfig>(
  "ride/getAllVehicles",
  async (_, { rejectWithValue }) => {
    try {
      return await ridesApi.getVehicles();
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to fetch vehicles"));
    }
  }
);

export const calculateTotalDistancePrice = createAsyncThunk<PriceResponse, unknown, RideThunkConfig>(
  "ride/calculateTotalDistancePrice",
  async (distanceDetails, { rejectWithValue }) => {
    try {
      return await ridesApi.calculatePrice(distanceDetails);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to calculate price"));
    }
  }
);

export const getRidesOngoingForCustomer = createAsyncThunk<RidesResponse, void, RideThunkConfig>(
  "ride/getRidesOngoingForCustomer",
  async (_, { rejectWithValue }) => {
    try {
      return await ridesApi.getOngoing();
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to fetch ongoing rides"));
    }
  }
);

export const getRidesForCustomer = createAsyncThunk<RidesResponse, void, RideThunkConfig>(
  "ride/getRidesForCustomer",
  async (_, { rejectWithValue }) => {
    try {
      return await ridesApi.getCustomerRides();
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to fetch rides"));
    }
  }
);

export const getRideById = createAsyncThunk<Ride, string, RideThunkConfig>(
  "ride/getRideById",
  async (id, { rejectWithValue }) => {
    try {
      return await ridesApi.getById(id);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to fetch ride"));
    }
  }
);

export const cancelRide = createAsyncThunk<CancelRideResponse, string, RideThunkConfig>(
  "ride/cancelRide",
  async (rideId, { rejectWithValue }) => {
    try {
      return await ridesApi.cancel(rideId);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to cancel ride"));
    }
  }
);

export const rateRider = createAsyncThunk<unknown, RateRiderPayload, RideThunkConfig>(
  "ride/rateRider",
  async (payload, { rejectWithValue }) => {
    try {
      return await ridesApi.rateRider(payload);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to rate rider"));
    }
  }
);

export const rideThunks = [
  bookRide,
  getAllVehicles,
  calculateTotalDistancePrice,
  getRidesOngoingForCustomer,
  getRidesForCustomer,
  getRideById,
  cancelRide,
  rateRider,
] as const;
