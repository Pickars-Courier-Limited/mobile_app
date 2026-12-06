import { createSelector } from "@reduxjs/toolkit";
import type { RootState } from "@/store";
import { ridesAdapter } from "./rides.adapter";
import type { Ride } from "./rides.types";

const selectRidesState = (state: RootState) => state.rides;

export const {
  selectAll: selectAllCachedRides,
  selectById: selectRideById,
  selectEntities: selectRideEntities,
} = ridesAdapter.getSelectors(selectRidesState);

const pick = (entities: Record<string, Ride>, ids: string[]) =>
  ids.map((id) => entities[id]).filter(Boolean);

export const selectCustomerRides = createSelector(
  [selectRideEntities, (s: RootState) => s.rides.allRideIds],
  pick
);

export const selectOngoingRides = createSelector(
  [selectRideEntities, (s: RootState) => s.rides.ongoingRideIds],
  pick
);

export const selectCurrentRide = (state: RootState): Ride | null =>
  state.rides.currentRideId ? state.rides.entities[state.rides.currentRideId] ?? null : null;

export const selectVehicles = (state: RootState) => state.rides.vehicles;
export const selectRidesStatus = (state: RootState) => state.rides.status;
export const selectRidesError = (state: RootState) => state.rides.error;
export const selectIsRidesLoading = (state: RootState) => state.rides.status === "loading";
