import httpClient from "./httpClient";
import { ENDPOINTS } from "./endpoints";

export interface PushMessageInput {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushSendResult {
  success: boolean;
  message: string;
  targeted: number;
  sent: number;
  failed: number;
  removed: number;
}

export interface PushStats {
  devices: number;
  linkedDevices: number;
  anonymousDevices: number;
}

export interface PushDeviceRow {
  token: string;
  platform: string;
  lastSeenAt: string | null;
  source: "device" | "legacy";
  user: { id: string; name: string; email: string | null; phoneNumber: string | null } | null;
}

export const adminPushApi = {
  devices: (search?: string) =>
    httpClient
      .get<{ count: number; devices: PushDeviceRow[] }>(ENDPOINTS.adminPush.devices, {
        params: { search: search || undefined, limit: 500 },
      })
      .then((r) => r.data.devices),
  sendToTokens: (tokens: string[], input: PushMessageInput) =>
    httpClient
      .post<PushSendResult>(ENDPOINTS.adminPush.toTokens, { tokens, ...input })
      .then((r) => r.data),
  stats: () => httpClient.get<PushStats>(ENDPOINTS.adminPush.stats).then((r) => r.data),
  broadcast: (input: PushMessageInput) =>
    httpClient.post<PushSendResult>(ENDPOINTS.adminPush.broadcast, input).then((r) => r.data),
  sendToUser: (recipient: string, input: PushMessageInput) =>
    httpClient
      .post<PushSendResult>(ENDPOINTS.adminPush.toUser, { recipient, ...input })
      .then((r) => r.data),
};
