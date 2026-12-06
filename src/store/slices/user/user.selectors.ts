import { createSelector } from "@reduxjs/toolkit";
import type { RootState } from "@/store";

export const selectUserState = (state: RootState) => state.user;
export const selectUserProfile = (state: RootState) => state.user.profile;
export const selectUserLoading = (state: RootState) => state.user.loading;
export const selectUserError = (state: RootState) => state.user.error;
export const selectUserSuccess = (state: RootState) => state.user.success;
export const selectPhoneCheckResult = (state: RootState) => state.user.phoneCheckResult;

export const selectUserFullName = createSelector(selectUserProfile, (profile) =>
  profile ? `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim() : ""
);
