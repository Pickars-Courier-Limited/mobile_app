import type { ApiErrorBody } from "@/services/api/errors";

export type RequestStatus = "idle" | "loading" | "succeeded" | "failed";

export interface AuthUser {
  id: string;
  _id?: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  countryCode?: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
  message?: string;
  /** Present on successful verification. */
  accessToken: string;
  refreshToken?: string;
  [key: string]: unknown;
}

/** Rejection payload for auth thunks: the server's error body. */
export type ErrorResponse = ApiErrorBody;

export interface ResendOtpResponse {
  message: string;
  attemptsLeft?: number;
}

export interface PhonePayload {
  phoneNumber: string;
}

export type LoginPayload = PhonePayload;

export interface OtpPayload extends PhonePayload {
  otp: string;
}

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  countryCode: string;
  email?: string;
  [key: string]: unknown;
}

export interface AuthState {
  user: AuthUser | null;
  token: string | null;
  status: RequestStatus;
  error: string | null;
}
