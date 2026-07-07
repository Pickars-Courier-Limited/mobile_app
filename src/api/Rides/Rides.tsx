import {
  createSlice,
  createAsyncThunk,
  PayloadAction,
  UnknownAction,
} from "@reduxjs/toolkit";
import axiosInstance from "../axiosInstance";

/* ================= TYPES & INTERFACES ================= */

export interface Ride {
  _id: string;
  trackingId: string;
  deliveryDropoff: Array<{
    id: string;
    deliveryLatitude: number;
    deliveryLongitude: number;
    deliveryAddress: string;
    receiverName: string;
    receiverPhoneNumber: string;
    items: Array<{ itemName: string }>;
    price?: number;
  }>;
  totalPrice?: number;
  discountedPrice?: number;
  pickup: {
    pickupLatitude: number;
    pickupLongitude: number;
    pickupAddress: string;
    choices?: any;
    totalDistanceInKm?: any;
  };
  rider?: {
    firstName: string;
    lastName: string;
    plateNumber: string;
    phoneNumber: string;
    vehicleName: string;
  };
  status: string;
  createdAt: string;
  customer?: any;
  paid?: any;
}

interface RidesResponse {
  rides: Ride[];
  message?: string;
}

interface PriceResponse {
  distance: string;
  price: number;
  choices?: any;
  totalDistanceInKm?: any;
}

interface BookingResponse {
  ride: Ride;
  message: string;
}

interface ThunkConfig {
  rejectValue: string;
}

export interface RideState {
  booking: Ride | null;
  vehicles: any[];
  ongoingRides: Ride[];
  allRides: Ride[];
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
}

/* ================= ASYNC THUNKS ================= */

export const bookRide = createAsyncThunk<BookingResponse, any, ThunkConfig>(
  "ride/bookRide",
  async (rideDetails, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "/api/ride/book-a-ride/customer/booking",
        rideDetails
      );
      return response.data as BookingResponse;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to book ride"
      );
    }
  }
);

export const getAllVehicles = createAsyncThunk<any[], void, ThunkConfig>(
  "ride/getAllVehicles",
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get("/api/vehicle");
      return response.data as any[];
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch vehicles"
      );
    }
  }
);

export const calculateTotalDistancePrice = createAsyncThunk<
  PriceResponse,
  any,
  ThunkConfig
>(
  "ride/calculateTotalDistancePrice",
  async (distanceDetails, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "/api/ride/calculate-total-distance-price",
        distanceDetails
      );
      return response.data as PriceResponse;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to calculate price"
      );
    }
  }
);

export const getRidesOngoingForCustomer = createAsyncThunk<
  RidesResponse,
  void,
  ThunkConfig
>("ride/getRidesOngoingForCustomer", async (_, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.get("/api/ride/customer/ongoing");
    return response.data as RidesResponse;
  } catch (error: any) {
    return rejectWithValue(
      error.response?.data?.message || "Failed to fetch ongoing rides"
    );
  }
});

export const getRidesForCustomer = createAsyncThunk<
  RidesResponse,
  void,
  ThunkConfig
>("ride/getRidesForCustomer", async (_, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.get("/api/ride/customer/rides");
    return response.data as RidesResponse;
  } catch (error: any) {
    return rejectWithValue(
      error.response?.data?.message || "Failed to fetch rides"
    );
  }
});

export const getRideById = createAsyncThunk<Ride, string, ThunkConfig>(
  "ride/getRideById",
  async (id, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/api/ride/${id}`);
      return response.data as Ride;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch ride"
      );
    }
  }
);

export const cancelRide = createAsyncThunk<any, string, ThunkConfig>(
  "ride/cancelRide",
  async (rideId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.put(
        `/api/ride/cancel-ride/quick-cancel/${rideId}`,
        {}
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to cancel ride"
      );
    }
  }
);

export const rateRider = createAsyncThunk<
  any,
  { riderId: string; rating: number; rideId: string },
  ThunkConfig
>(
  "ride/rateRider",
  async ({ riderId, rating, rideId }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        `/api/ride/rating/customer/rating-rider/${riderId}`,
        { rating, rideId }
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to rate rider"
      );
    }
  }
);

/* ================= RIDE SLICE ================= */

const initialState: RideState = {
  booking: null,
  vehicles: [],
  ongoingRides: [],
  allRides: [],
  status: "idle",
  error: null,
};

const rideSlice = createSlice({
  name: "ride",
  initialState,
  reducers: {
    clearBookingState: (state: RideState) => {
      state.booking = null;
      state.status = "idle";
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      /* ================= SUCCESS CASES ================= */
      .addCase(
        bookRide.fulfilled,
        (state: RideState, action: PayloadAction<BookingResponse>) => {
          state.status = "succeeded";
          state.booking = action.payload.ride;
        }
      )
      .addCase(
        getAllVehicles.fulfilled,
        (state: RideState, action: PayloadAction<any[]>) => {
          state.status = "succeeded";
          state.vehicles = action.payload;
        }
      )
      .addCase(
        getRidesOngoingForCustomer.fulfilled,
        (state: RideState, action: PayloadAction<RidesResponse>) => {
          state.status = "succeeded";
          state.ongoingRides = action.payload.rides;
        }
      )
      .addCase(
        getRidesForCustomer.fulfilled,
        (state: RideState, action: PayloadAction<RidesResponse>) => {
          state.status = "succeeded";
          state.allRides = action.payload.rides;
        }
      )
      .addCase(
        getRideById.fulfilled,
        (state: RideState, action: PayloadAction<Ride>) => {
          state.status = "succeeded";
          state.booking = action.payload;
        }
      )
      .addCase(calculateTotalDistancePrice.fulfilled, (state: RideState) => {
        state.status = "succeeded";
      })
      .addCase(rateRider.fulfilled, (state: RideState) => {
        state.status = "succeeded";
      })
      .addCase(cancelRide.fulfilled, (state: RideState) => {
        state.status = "succeeded";
      })

      /* ================= MATCHERS ================= */
      .addMatcher(
        (action: UnknownAction) => action.type.endsWith("/pending"),
        (state: RideState) => {
          state.status = "loading";
          state.error = null;
        }
      )
      .addMatcher(
        (
          action: UnknownAction
        ): action is UnknownAction & { payload: string } =>
          action.type.endsWith("/rejected"),
        (state: RideState, action) => {
          state.status = "failed";
          state.error = action.payload || "An error occurred";
        }
      );
  },
});

export const { clearBookingState } = rideSlice.actions;
export default rideSlice.reducer;
