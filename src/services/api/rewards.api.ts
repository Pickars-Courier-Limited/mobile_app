import { safeDeviceInfo } from "@/services/device/deviceInfo";
import httpClient from "./httpClient";
import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";
import type { PickedImage } from "@/services/media/pickImage";

// ───────── types ─────────
export type WalletTxType = "earned" | "bonus" | "spent" | "refund" | "adjustment";
export interface WalletTx {
  _id: string;
  type: WalletTxType;
  amount: number; // signed
  balanceAfter: number;
  note?: string;
  rideId?: string;
  createdAt: string;
}
export interface Breakdown {
  fare: number;
  voucherCode?: string | null;
  voucherDiscount: number;
  walletApplied: number;
  payable: number;
}
export interface Quote extends Breakdown {
  walletBalance: number;
  voucher?: { code: string; discountType: "fixed" | "percent"; value: number } | null;
  voucherError?: { code: string; message: string } | null;
  paystackMinimum: number;
}
export type StartResult =
  | { status: "paid"; intentId: string; breakdown: Breakdown; updatedRide: any }
  | { status: "requires_payment"; intentId: string; reference: string; checkout_url: string; breakdown: Breakdown };

export interface Me {
  _id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phoneNumber: string;
  countryCode?: string;
  imageUrl: string | null;
  walletBalance: number;
  marketingEmails: boolean;
  /** Opt-in 4-digit Delivery PIN on new bookings (default off). */
  requireDeliveryPin?: boolean;
}

export interface AdminUserRow {
  _id: string;
  name: string;
  email: string | null;
  phoneNumber: string | null;
  imageUrl: string | null;
  walletBalance: number;
  appOpenCount: number;
  lastOpenedAt: string | null;
  rides: number;
  completedRides: number;
  createdAt: string;
}
export type VoucherState = "active" | "inactive" | "expired" | "used_up";
export interface VoucherRow {
  _id: string;
  code: string;
  discountType: "fixed" | "percent";
  value: number;
  maxDiscount?: number | null;
  minFare?: number;
  expiresAt?: string | null;
  maxUses?: number | null;
  usedCount: number;
  perUserLimit: number;
  active: boolean;
  note?: string;
  batchId?: string;
  createdAt: string;
  state?: VoucherState;
}
export interface VoucherSpec {
  code?: string;
  count?: number;
  prefix?: string;
  discountType: "fixed" | "percent";
  value: number;
  maxDiscount?: number | null;
  minFare?: number;
  expiresAt?: string | null;
  maxUses?: number | null;
  perUserLimit?: number;
  note?: string;
}

// ───────── customer ─────────
export const walletApi = {
  get: () =>
    httpClient
      .get<{ balance: number; rewardPerRide: number; transactions: WalletTx[] }>("/api/v1/wallet")
      .then((r) => r.data),
  more: (before: string) =>
    httpClient
      .get<{ transactions: WalletTx[] }>("/api/v1/wallet/transactions", { params: { before, limit: 20 } })
      .then((r) => r.data.transactions),
};

export const checkoutApi = {
  quote: (rideId: string, useWallet: boolean, voucherCode?: string | null) =>
    httpClient
      .post<{ quote: Quote }>("/api/v1/checkout/quote", { rideId, useWallet, voucherCode: voucherCode || undefined })
      .then((r) => r.data.quote),
  start: (rideId: string, useWallet: boolean, voucherCode?: string | null) =>
    httpClient
      .post<StartResult>("/api/v1/checkout/start", { rideId, useWallet, voucherCode: voucherCode || undefined })
      .then((r) => r.data),
  cancel: (intentId: string) =>
    httpClient.post<{ status: string; message?: string; ride?: any }>(`/api/v1/checkout/${intentId}/cancel`).then((r) => r.data),
};

export const accountApi = {
  me: () => httpClient.get<{ user: Me }>("/api/v1/account/me").then((r) => r.data.user),
  /** Counts the open and refreshes this device's details (version analytics). */
  appOpen: async () => {
    return httpClient.post("/api/v1/account/app-open", { device: await safeDeviceInfo() }).then(() => undefined);
  },
  setDeliveryPin: (enabled: boolean) =>
    httpClient.put<{ requireDeliveryPin: boolean }>("/api/v1/account/delivery-pin", { enabled }).then((r) => r.data.requireDeliveryPin),
  setMarketing: (enabled: boolean) =>
    httpClient.put<{ marketingEmails: boolean }>("/api/v1/account/marketing", { enabled }).then((r) => r.data.marketingEmails),
  requestEmailChange: (email: string) =>
    httpClient.post<{ sentTo: string; expiresInSeconds?: number }>("/api/v1/account/change-email/request", { email }).then((r) => r.data),
  verifyEmailChange: (code: string) =>
    httpClient.post<{ user: Me }>("/api/v1/account/change-email/verify", { code }).then((r) => r.data.user),
  requestPhoneChange: (phoneNumber: string, countryCode: string) =>
    httpClient
      .post<{ sentTo: string; expiresInSeconds?: number }>("/api/v1/account/change-phone/request", { phoneNumber, countryCode })
      .then((r) => r.data),
  verifyPhoneChange: (code: string) =>
    httpClient.post<{ user: Me }>("/api/v1/account/change-phone/verify", { code }).then((r) => r.data.user),

  /** Clears the profile photo; the apps fall back to the default avatar. */
  removeAvatar: () => httpClient.delete<{ url: null; user: Me }>("/api/v1/account/avatar").then((r) => r.data),

  /** Multipart avatar upload via XHR (Expo's fetch rejects RN file parts). */
  uploadAvatar: async (image: PickedImage, onProgress?: (f: number) => void): Promise<string> => {
    const token = await getAuthToken();
    const type = image.mimeType === "image/jpg" ? "image/jpeg" : image.mimeType || "image/jpeg";
    const name = image.fileName || `avatar_${Date.now()}.jpg`;
    const form = new FormData();
    form.append("image", { uri: image.uri, name, type } as any);
    return new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${BaseUrl}/api/v1/account/avatar`);
      xhr.setRequestHeader("Authorization", `Bearer ${token ?? ""}`);
      xhr.setRequestHeader("Accept", "application/json");
      xhr.timeout = 60000;
      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
        };
      }
      xhr.onload = () => {
        let body: any = {};
        try {
          body = JSON.parse(xhr.responseText || "{}");
        } catch {
          /* non-JSON */
        }
        if (xhr.status >= 200 && xhr.status < 300 && body?.url) resolve(body.url);
        else reject(new Error(body?.message || "Couldn't upload your photo."));
      };
      xhr.onerror = () => reject(new Error("Network error while uploading your photo."));
      xhr.ontimeout = () => reject(new Error("Uploading took too long. Try again."));
      xhr.send(form);
    });
  },
};

// ───────── admin (server re-checks the admin email on every call) ─────────
export type VersionRow = { version: string; count: number; ios: number; android: number; other: number; share: number };
export type AudienceAnalytics = {
  latest: { ios: string; android: string };
  total: number;
  os: { ios: number; android: number; other: number; iosShare: number; androidShare: number };
  topVersions: VersionRow[];
  outdated: { count: number; share: number; versions: { version: string; count: number }[] };
  upToDate: { count: number; share: number };
  unknownVersion: number;
};
export type DeviceAnalytics = { days: number; target: string | null; customers: AudienceAnalytics; drivers: AudienceAnalytics; generatedAt: string };

export const adminRewardsApi = {
  deviceAnalytics: (params: { days?: number; target?: string | null } = {}) =>
    httpClient
      .get<{ analytics: DeviceAnalytics }>("/api/v1/admin-app/device-analytics", { params: { days: params.days, target: params.target || undefined } })
      .then((r) => r.data.analytics),
  users: (params: { q?: string; sort?: "rides" | "opens" | "recent" | "balance"; limit?: number; skip?: number }) =>
    httpClient.get<{ total: number; users: AdminUserRow[] }>("/api/v1/admin-app/users", { params }).then((r) => r.data),
  topUp: (userId: string, amount: number, note: string, notify = true) =>
    httpClient
      .post<{ balance: number }>("/api/v1/admin-app/wallet/topup", { userId, amount, note, notify })
      .then((r) => r.data),
  bulkTopUp: (body: {
    mode: "fixed" | "random";
    amount?: number;
    min?: number;
    max?: number;
    userIds?: string[];
    all?: boolean;
    q?: string;
    note?: string;
    notify?: boolean;
  }) =>
    httpClient
      .post<{ users: number; totalAmount: number; batchId: string; failed?: { userId: string; error: string }[] }>("/api/v1/admin-app/wallet/bulk-topup", body)
      .then((r) => r.data),
  vouchers: (status: "all" | "active" | "inactive" | "expired" = "all", q?: string) =>
    httpClient
      .get<{ vouchers: VoucherRow[] }>("/api/v1/admin-app/vouchers", { params: { status, q: q || undefined, limit: 200 } })
      .then((r) => r.data.vouchers),
  createVouchers: (spec: VoucherSpec) =>
    httpClient.post<{ vouchers: VoucherRow[] }>("/api/v1/admin-app/vouchers", spec).then((r) => r.data.vouchers),
  setVoucherActive: (id: string, active: boolean) =>
    httpClient.patch<{ voucher: VoucherRow }>(`/api/v1/admin-app/vouchers/${id}`, { active }).then((r) => r.data.voucher),
  sendVoucher: (id: string, body: { userIds?: string[]; all?: boolean; note?: string }) =>
    httpClient.post<{ code: string; users: number }>(`/api/v1/admin-app/vouchers/${id}/send`, body).then((r) => r.data),
};
