import httpClient from "./httpClient";
import { ENDPOINTS } from "./endpoints";
import type { AuthResponse, OtpPayload, PhonePayload } from "@/store/slices/auth/auth.types";
import type {
  NotificationPreferences,
  PhoneCheckResult,
  UserProfile,
} from "@/store/slices/user/user.types";

export const userApi = {
  getProfile: () => httpClient.get<UserProfile>(ENDPOINTS.user.profile).then((r) => r.data),
  updateProfile: (body: Partial<UserProfile>) =>
    httpClient.put<UserProfile>(ENDPOINTS.user.profileUpdate, body).then((r) => r.data),
  checkPhone: (body: PhonePayload) =>
    httpClient.post<PhoneCheckResult>(ENDPOINTS.user.checkPhone, body).then((r) => r.data),
  verifyAccount: (body: OtpPayload) =>
    httpClient.post<AuthResponse>(ENDPOINTS.auth.verify, body).then((r) => r.data),
  updatePreferences: (body: NotificationPreferences) =>
    httpClient.put<{ user: UserProfile }>(ENDPOINTS.user.preferences, body).then((r) => r.data.user),
  requestPhoneUpdate: (body: Partial<UserProfile>) =>
    httpClient.post(ENDPOINTS.user.phoneUpdateRequest, body).then((r) => r.data),
  verifyPhoneUpdate: (body: Partial<UserProfile>) =>
    httpClient.post(ENDPOINTS.user.phoneUpdateVerify, body).then((r) => r.data),
  sendOtp: (body: PhonePayload) => httpClient.post(ENDPOINTS.user.sendOtp, body).then(() => undefined),
  verifyOtp: (body: OtpPayload) => httpClient.post(ENDPOINTS.user.verifyOtp, body).then(() => undefined),
  getReceivingRidesDetails: () =>
    httpClient.get<UserProfile>(ENDPOINTS.user.receivingRidesDetails).then((r) => r.data),
};
