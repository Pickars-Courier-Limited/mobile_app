import { createAsyncThunk } from "@reduxjs/toolkit";
import { authApi } from "@/services/api/auth.api";
import { getErrorBody } from "@/services/api/errors";
import type {
  AuthResponse,
  ErrorResponse,
  LoginPayload,
  OtpPayload,
  PhonePayload,
  RegisterPayload,
  ResendOtpResponse,
} from "./auth.types";

type AuthThunkConfig = { rejectValue: ErrorResponse };

export const loginUser = createAsyncThunk<AuthResponse, LoginPayload, AuthThunkConfig>(
  "auth/login",
  async (credentials, { rejectWithValue }) => {
    try {
      return await authApi.login(credentials);
    } catch (error) {
      return rejectWithValue(getErrorBody(error, "Login failed"));
    }
  }
);

export const registerUser = createAsyncThunk<AuthResponse, RegisterPayload, AuthThunkConfig>(
  "auth/register",
  async (details, { rejectWithValue }) => {
    try {
      return await authApi.register(details);
    } catch (error) {
      return rejectWithValue(getErrorBody(error, "Registration failed"));
    }
  }
);

export const verifyAccount = createAsyncThunk<AuthResponse, OtpPayload, AuthThunkConfig>(
  "auth/verifyAccount",
  async (payload, { rejectWithValue }) => {
    try {
      return await authApi.verify(payload);
    } catch (error) {
      return rejectWithValue(getErrorBody(error, "Verification failed"));
    }
  }
);

export const resendOtp = createAsyncThunk<ResendOtpResponse, PhonePayload, AuthThunkConfig>(
  "auth/resendOtp",
  async (payload, { rejectWithValue }) => {
    try {
      return await authApi.resendOtp(payload);
    } catch (error) {
      return rejectWithValue(getErrorBody(error, "Resend failed"));
    }
  }
);

export const checkServerStatus = createAsyncThunk<{ message: string }, void, AuthThunkConfig>(
  "auth/checkServerStatus",
  async (_, { rejectWithValue }) => {
    try {
      return await authApi.healthCheck();
    } catch (error) {
      return rejectWithValue(getErrorBody(error, "Server down"));
    }
  }
);

export const deleteAccount = createAsyncThunk<
  { success: boolean; message: string },
  PhonePayload,
  AuthThunkConfig
>("auth/deleteAccount", async (payload, { rejectWithValue }) => {
  try {
    return await authApi.deleteAccount(payload);
  } catch (error) {
    return rejectWithValue(getErrorBody(error, "Failed to delete account"));
  }
});

export const authThunks = [
  loginUser,
  registerUser,
  verifyAccount,
  resendOtp,
  checkServerStatus,
  deleteAccount,
] as const;
