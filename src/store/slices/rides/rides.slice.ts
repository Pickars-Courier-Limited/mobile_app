import { createSlice, isFulfilled, isPending, isRejected } from "@reduxjs/toolkit";
import { ridesAdapter } from "./rides.adapter";
import {
  bookRide,
  cancelRide,
  getAllVehicles,
  getRideById,
  getRidesForCustomer,
  getRidesOngoingForCustomer,
  rideThunks,
} from "./rides.thunks";
import type { Ride, RidesState } from "./rides.types";

const initialState: RidesState = ridesAdapter.getInitialState({
  allRideIds: [],
  ongoingRideIds: [],
  currentRideId: null,
  vehicles: [],
  status: "idle",
  error: null,
});

const idsOf = (rides: Ride[] = []) => rides.filter((r) => r?._id).map((r) => r._id);

const ridesSlice = createSlice({
  name: "ride",
  initialState,
  reducers: {
    clearBookingState(state) {
      state.currentRideId = null;
      state.status = "idle";
      state.error = null;
    },
    /** Upserts a ride pushed over the socket (e.g. "rideBooked" events). */
    rideReceived(state, action: { payload: Ride }) {
      if (action.payload?._id) ridesAdapter.upsertOne(state, action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bookRide.fulfilled, (state, action) => {
        const ride = action.payload.ride ?? action.payload.rideRequest;
        if (ride?._id) {
          ridesAdapter.upsertOne(state, ride);
          state.currentRideId = ride._id;
        }
      })
      .addCase(getAllVehicles.fulfilled, (state, action) => {
        state.vehicles = action.payload;
      })
      .addCase(getRidesOngoingForCustomer.fulfilled, (state, action) => {
        const rides = action.payload.rides ?? [];
        ridesAdapter.upsertMany(state, rides.filter((r) => r?._id));
        state.ongoingRideIds = idsOf(rides);
      })
      .addCase(getRidesForCustomer.fulfilled, (state, action) => {
        const rides = action.payload.rides ?? [];
        ridesAdapter.upsertMany(state, rides.filter((r) => r?._id));
        state.allRideIds = idsOf(rides);
      })
      .addCase(getRideById.fulfilled, (state, action) => {
        if (action.payload?._id) {
          ridesAdapter.upsertOne(state, action.payload);
          state.currentRideId = action.payload._id;
        }
      })
      .addCase(cancelRide.fulfilled, (state, action) => {
        state.ongoingRideIds = state.ongoingRideIds.filter((id) => id !== action.meta.arg);
      })
      // Status tracking is scoped to this slice's own thunks only.
      .addMatcher(isPending(...rideThunks), (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addMatcher(isFulfilled(...rideThunks), (state) => {
        state.status = "succeeded";
      })
      .addMatcher(isRejected(...rideThunks), (state, action) => {
        state.status = "failed";
        state.error = (action.payload as string | undefined) || "An error occurred";
      });
  },
});

export const { clearBookingState, rideReceived } = ridesSlice.actions;
export default ridesSlice.reducer;
