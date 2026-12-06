import httpClient, { publicClient } from "./httpClient";
import { ENDPOINTS } from "./endpoints";
import type {
  AuthResponse,
  LoginPayload,
  OtpPayload,
  PhonePayload,
  RegisterPayload,
  ResendOtpResponse,
} from "@/store/slices/auth/auth.types";

export const authApi = {
  login: (body: LoginPayload) =>
    publicClient.post<AuthResponse>(ENDPOINTS.auth.login, body).then((r) => r.data),
  register: (body: RegisterPayload) =>
    publicClient.post<AuthResponse>(ENDPOINTS.auth.register, body).then((r) => r.data),
  verify: (body: OtpPayload) =>
    publicClient.post<AuthResponse>(ENDPOINTS.auth.verify, body).then((r) => r.data),
  resendOtp: (body: PhonePayload) =>
    publicClient.post<ResendOtpResponse>(ENDPOINTS.auth.resendOtp, body).then((r) => r.data),
  healthCheck: () =>
    httpClient.get<{ message: string }>(ENDPOINTS.user.healthCheck).then((r) => r.data),
  deleteAccount: (body: PhonePayload) =>
    httpClient
      .delete<{ success: boolean; message: string }>(ENDPOINTS.auth.deleteAccount, { data: body })
      .then((r) => r.data),
};
