import {
  createSlice,
  createAsyncThunk,
  PayloadAction,
  UnknownAction,
} from "@reduxjs/toolkit";
import axios from "axios";
import { BaseUrl } from "../baseurl";
import axiosInstance from "../axiosInstance";
import AsyncStorage from "@react-native-async-storage/async-storage";

/* ================= TYPES & INTERFACES ================= */

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  countryCode?: string;
  _id?: any;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
  message?: any;
  accessToken?: any;
  refreshToken?: any;
}

export interface ErrorResponse {
  message: string;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  token: null,
  status: "idle",
  error: null,
};

/**
 * CUSTOM TYPE GUARD
 * This replaces axios.isAxiosError and fixes the ts(2339) error.
 */
function isAxiosError(
  error: any
): error is { response: { data: ErrorResponse } } {
  return error && error.response && error.response.data;
}

/* ================= ASYNC THUNKS ================= */

export const loginUser = createAsyncThunk<
  AuthResponse,
  { phoneNumber: string },
  { rejectValue: ErrorResponse }
>("auth/login", async (credentials, { rejectWithValue }) => {
  try {
    const { data } = await axios.post(`${BaseUrl}/api/auth/login`, credentials);
    return data as AuthResponse;
  } catch (error: any) {
    if (isAxiosError(error)) {
      return rejectWithValue(error.response.data);
    }
    return rejectWithValue({ message: "Login failed" });
  }
});

export const registerUser = createAsyncThunk<
  AuthResponse,
  any,
  { rejectValue: ErrorResponse }
>("auth/register", async (userDetails, { rejectWithValue }) => {
  try {
    const { data } = await axios.post(
      `${BaseUrl}/api/auth/register`,
      userDetails
    );
    return data as AuthResponse;
  } catch (error: any) {
    if (isAxiosError(error)) {
      return rejectWithValue(error.response.data);
    }
    return rejectWithValue({ message: "Registration failed" });
  }
});

export const verifyAccount = createAsyncThunk<
  AuthResponse,
  { phoneNumber: string; otp: string },
  { rejectValue: ErrorResponse }
>("auth/verifyAccount", async (payload, { rejectWithValue }) => {
  try {
    const { data } = await axios.post(`${BaseUrl}/api/auth/verify`, payload);
    return data as AuthResponse;
  } catch (error: any) {
    if (isAxiosError(error)) {
      return rejectWithValue(error.response.data);
    }
    return rejectWithValue({ message: "Verification failed" });
  }
});

export const resendOtp = createAsyncThunk<
  { message: string },
  { phoneNumber: string },
  { rejectValue: ErrorResponse }
>("auth/resendOtp", async (payload, { rejectWithValue }) => {
  try {
    const { data } = await axios.post<{ message: string }>(
      `${BaseUrl}/api/auth/resend-otp`,
      payload
    );
    return data;
  } catch (error: any) {
    if (isAxiosError(error)) {
      return rejectWithValue(error.response.data);
    }
    return rejectWithValue({ message: "Resend failed" });
  }
});

export const checkServerStatus = createAsyncThunk<
  { message: string },
  void,
  { rejectValue: ErrorResponse }
>("auth/checkServerStatus", async (_, { rejectWithValue }) => {
  try {
    const { data } = await axiosInstance.get<{ message: string }>(
      "/api/user/healthCheck"
    );
    return data;
  } catch (error: any) {
    if (isAxiosError(error)) {
      return rejectWithValue(error.response.data);
    }
    return rejectWithValue({ message: "Server down" });
  }
});

/* ================= AUTH SLICE ================= */

export const deleteAccount = createAsyncThunk<
  { success: boolean; message: string },
  { phoneNumber: string },
  { rejectValue: ErrorResponse }
>("auth/deleteAccount", async (payload, { rejectWithValue }) => {
  try {
    // We use axiosInstance because this is a protected route
    const { data } = await axiosInstance.delete(
      `/api/auth/delete-account`,
      { data: payload } // For DELETE requests with a body, we use the 'data' property
    );
    return data;
  } catch (error: any) {
    if (isAxiosError(error)) {
      return rejectWithValue(error.response.data);
    }
    return rejectWithValue({ message: "Failed to delete account" });
  }
});

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout(state) {
      state.user = null;
      state.token = null;
      state.status = "idle";
      state.error = null;
      AsyncStorage.removeItem("accessToken");
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(
        loginUser.fulfilled,
        (state, action: PayloadAction<AuthResponse>) => {
          state.status = "succeeded";
          state.user = action.payload.user;
          state.token = action.payload.token;
        }
      )
      .addCase(
        registerUser.fulfilled,
        (state, action: PayloadAction<AuthResponse>) => {
          state.status = "succeeded";
          state.user = action.payload.user;
          state.token = action.payload.token;
        }
      )
      .addCase(
        verifyAccount.fulfilled,
        (state, action: PayloadAction<AuthResponse>) => {
          state.status = "succeeded";
          state.user = action.payload.user;
          state.token = action.payload.token;
        }
      )
      .addCase(deleteAccount.fulfilled, (state) => {
        // Reset state upon successful deletion
        state.user = null;
        state.token = null;
        state.status = "idle";
        state.error = null;
        console.log("✅ Account deleted in Redux state");
      })

      .addCase(resendOtp.fulfilled, (state) => {
        state.status = "succeeded";
      })
      .addCase(checkServerStatus.fulfilled, (state) => {
        state.status = "succeeded";
      })
      .addMatcher(
        (action: UnknownAction) => action.type.endsWith("/pending"),
        (state) => {
          state.status = "loading";
          state.error = null;
        }
      )
      .addMatcher(
        (
          action: UnknownAction
        ): action is UnknownAction & { payload: ErrorResponse } =>
          action.type.endsWith("/rejected"),
        (state, action) => {
          state.status = "failed";
          state.error =
            action.payload?.message || "An unexpected error occurred";
        }
      );
  },
});

export const { logout } = authSlice.actions;
export default authSlice.reducer;
