import { createSlice, isFulfilled, isPending, isRejected } from "@reduxjs/toolkit";
import {
  checkPhoneNumberAgainstUser,
  getUserProfile,
  updateNotificationPreferences,
  updatePhoneNumberRequest,
  updateUserProfile,
  userThunks,
  verifyAccount,
  verifyPhoneNumberChange,
} from "./user.thunks";
import type { UserProfile, UserState } from "./user.types";

const initialState: UserState = {
  profile: null,
  phoneCheckResult: null,
  loading: false,
  error: null,
  success: null,
};

const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    clearStatus(state) {
      state.success = null;
      state.error = null;
    },
    clearUserProfile(state) {
      state.profile = null;
    },
    /** Merge fields returned by /api/v1/account (avatar, email/phone change, wallet). */
    patchUserProfile(state, action: { payload: Partial<UserProfile> }) {
      if (state.profile) state.profile = { ...state.profile, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(getUserProfile.fulfilled, (state, action) => {
        state.profile = action.payload;
        state.success = "Profile fetched successfully";
      })
      .addCase(checkPhoneNumberAgainstUser.fulfilled, (state, action) => {
        state.phoneCheckResult = action.payload;
        state.success = "Phone number checked successfully";
      })
      .addCase(updateUserProfile.fulfilled, (state, action) => {
        state.profile = action.payload;
        state.success = "Profile updated successfully";
      })
      .addCase(verifyAccount.fulfilled, (state, action) => {
        const { user } = action.payload;
        if (user) {
          state.profile = { ...user, countryCode: user.countryCode || "" };
        }
        state.success = "Account verified successfully";
      })
      .addCase(updateNotificationPreferences.fulfilled, (state, action) => {
        state.profile = action.payload;
        state.success = "Preferences updated successfully";
      })
      .addCase(updatePhoneNumberRequest.fulfilled, (state) => {
        state.success = "OTP sent successfully";
      })
      .addCase(verifyPhoneNumberChange.fulfilled, (state) => {
        state.success = "Phone number verified successfully";
      })
      // Loading/error tracking is scoped to this slice's own thunks only.
      .addMatcher(isPending(...userThunks), (state) => {
        state.loading = true;
        state.error = null;
      })
      .addMatcher(isFulfilled(...userThunks), (state) => {
        state.loading = false;
      })
      .addMatcher(isRejected(...userThunks), (state, action) => {
        state.loading = false;
        const payload = action.payload as string | { message?: string } | undefined;
        state.error =
          typeof payload === "string" ? payload : payload?.message || "An error occurred";
      });
  },
});

export const { clearStatus, clearUserProfile, patchUserProfile } = userSlice.actions;
export default userSlice.reducer;
