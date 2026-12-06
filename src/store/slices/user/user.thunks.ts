import { createAsyncThunk } from "@reduxjs/toolkit";
import { userApi } from "@/services/api/user.api";
import { getErrorMessage } from "@/services/api/errors";
import type { AuthResponse, ErrorResponse, OtpPayload, PhonePayload } from "../auth/auth.types";
import type { NotificationPreferences, PhoneCheckResult, UserProfile } from "./user.types";

type UserThunkConfig = { rejectValue: string };

export const getUserProfile = createAsyncThunk<UserProfile, void, UserThunkConfig>(
  "user/getUserProfile",
  async (_, { rejectWithValue }) => {
    try {
      return await userApi.getProfile();
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to fetch profile"));
    }
  }
);

export const checkPhoneNumberAgainstUser = createAsyncThunk<
  PhoneCheckResult,
  PhonePayload,
  UserThunkConfig
>("user/checkPhoneNumberAgainstUser", async ({ phoneNumber }, { rejectWithValue }) => {
  try {
    return await userApi.checkPhone({ phoneNumber });
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, "Phone check failed"));
  }
});

export const updateUserProfile = createAsyncThunk<
  UserProfile,
  Partial<UserProfile>,
  UserThunkConfig
>("user/updateUserProfile", async (userData, { rejectWithValue }) => {
  try {
    return await userApi.updateProfile(userData);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, "Profile update failed"));
  }
});

/**
 * Authenticated account verification used by the OTP screen.
 * (Distinct from auth/verifyAccount, which uses the public client.)
 */
export const verifyAccount = createAsyncThunk<
  AuthResponse,
  OtpPayload,
  { rejectValue: ErrorResponse }
>("user/verifyAccount", async ({ phoneNumber, otp }, { rejectWithValue }) => {
  try {
    return await userApi.verifyAccount({ phoneNumber, otp });
  } catch (error) {
    return rejectWithValue({ message: getErrorMessage(error, "Verification failed") });
  }
});

export const updateNotificationPreferences = createAsyncThunk<
  UserProfile,
  NotificationPreferences,
  UserThunkConfig
>("user/updateNotificationPreferences", async (preferences, { rejectWithValue }) => {
  try {
    return await userApi.updatePreferences(preferences);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, "Failed to update preferences"));
  }
});

export const updatePhoneNumberRequest = createAsyncThunk<
  unknown,
  Partial<UserProfile>,
  UserThunkConfig
>("user/updatePhoneNumberRequest", async (data, { rejectWithValue }) => {
  try {
    return await userApi.requestPhoneUpdate(data);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, "Failed to request phone update"));
  }
});

export const verifyPhoneNumberChange = createAsyncThunk<
  unknown,
  Partial<UserProfile>,
  UserThunkConfig
>("user/verifyPhoneNumberChange", async (otpData, { rejectWithValue }) => {
  try {
    return await userApi.verifyPhoneUpdate(otpData);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, "Failed to verify phone number"));
  }
});

export const requestOtpForPhoneNumber = createAsyncThunk<void, PhonePayload, UserThunkConfig>(
  "user/requestOtpForPhoneNumber",
  async ({ phoneNumber }, { rejectWithValue }) => {
    try {
      await userApi.sendOtp({ phoneNumber });
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to send OTP"));
    }
  }
);

export const verifyUser = createAsyncThunk<void, OtpPayload, UserThunkConfig>(
  "user/verifyUser",
  async (payload, { rejectWithValue }) => {
    try {
      await userApi.verifyOtp(payload);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Verification failed"));
    }
  }
);

export const userThunks = [
  getUserProfile,
  checkPhoneNumberAgainstUser,
  updateUserProfile,
  verifyAccount,
  updateNotificationPreferences,
  updatePhoneNumberRequest,
  verifyPhoneNumberChange,
  requestOtpForPhoneNumber,
  verifyUser,
] as const;
