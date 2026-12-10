import httpClient from "./httpClient";
import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";
import { getDeviceId } from "@/services/device/deviceInfo";

export type SupportCategory = "report_ride" | "support" | "complaint" | "bug_report";
export type SupportStatus = "open" | "answered" | "resolved" | "closed";

export interface SupportMessage {
  _id?: string;
  from: "user" | "admin" | "system";
  senderName?: string;
  text: string;
  /** Photo in the chat (uploaded by the server — bug-report screenshots too). */
  imageUrl?: string;
  createdAt: string;
}

export interface SupportTicket {
  _id: string;
  ticketCode: string;
  category: SupportCategory;
  reason?: string;
  subject?: string;
  rideId?: string;
  rideTrackingCode?: string;
  status: SupportStatus;
  unread: number;
  lastMessageAt: string;
  createdAt: string;
  /** Only true for support admins (complainants can never call from a ticket). */
  canCall: boolean;
  messages: SupportMessage[];
  preview?: string;
  lastFrom?: string;
  requester?: { role: "customer" | "rider"; id: string; name?: string; phoneNumber?: string; email?: string; imageUrl?: string };
}

export interface NewTicket {
  category: SupportCategory;
  rideId?: string;
  reason?: string;
  subject?: string;
  message: string;
}

export type BugDiagnostics = Record<string, unknown>;

/** Multipart bug report via XHR (Expo's fetch rejects RN file parts). */
const sendBugReport = async (message: string, diagnostics: BugDiagnostics, screenshotUri?: string | null): Promise<SupportTicket> => {
  const token = await getAuthToken();
  const deviceId = await getDeviceId().catch(() => "");
  const form = new FormData();
  form.append("message", message);
  form.append("diagnostics", JSON.stringify(diagnostics));
  if (screenshotUri) form.append("image", { uri: screenshotUri, name: `bug_${Date.now()}.jpg`, type: "image/jpeg" } as any);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BaseUrl}/api/v1/support/bug-reports`);
    xhr.setRequestHeader("Authorization", `Bearer ${token ?? ""}`);
    xhr.setRequestHeader("Accept", "application/json");
    if (deviceId) xhr.setRequestHeader("X-Device-Id", deviceId);
    xhr.timeout = 60000;
    xhr.onload = () => {
      let body: any = {};
      try {
        body = JSON.parse(xhr.responseText || "{}");
      } catch {
        /* non-JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.ticket) resolve(body.ticket);
      else reject(Object.assign(new Error(body?.message || "Couldn't send the report."), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error("Network error while sending the report."));
    xhr.ontimeout = () => reject(new Error("Sending took too long. Try again."));
    xhr.send(form);
  });
};

export type ChatPhoto = { uri: string; mimeType?: string; fileName?: string };

/** Sends a photo (+ optional caption) into a support chat; XHR so RN file parts work. */
const sendChatPhoto = async (path: string, photo: ChatPhoto, text?: string, onProgress?: (f: number) => void): Promise<SupportTicket> => {
  const token = await getAuthToken();
  const type = photo.mimeType === "image/jpg" ? "image/jpeg" : photo.mimeType || "image/jpeg";
  const ext = (type.split("/")[1] || "jpg").replace("jpeg", "jpg");
  const form = new FormData();
  if (text && text.trim()) form.append("text", text.trim());
  form.append("image", { uri: photo.uri, name: photo.fileName || `photo_${Date.now()}.${ext}`, type } as any);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BaseUrl}${path}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token ?? ""}`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.timeout = 90000;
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
      if (xhr.status >= 200 && xhr.status < 300 && body?.ticket) resolve(body.ticket);
      else reject(Object.assign(new Error(body?.message || "Couldn't send the photo."), { status: xhr.status, response: { status: xhr.status, data: body } }));
    };
    xhr.onerror = () => reject(new Error("Network error while sending the photo."));
    xhr.ontimeout = () => reject(new Error("Sending the photo took too long. Try again."));
    xhr.send(form);
  });
};

export const supportApi = {
  sendPhoto: (id: string, photo: ChatPhoto, text?: string, onProgress?: (f: number) => void) =>
    sendChatPhoto(`/api/v1/support/tickets/${id}/images`, photo, text, onProgress),
  bugReport: sendBugReport,
  create: (body: NewTicket) => httpClient.post<{ ticket: SupportTicket }>("/api/v1/support/tickets", body).then((r) => r.data.ticket),
  mine: () => httpClient.get<{ tickets: SupportTicket[] }>("/api/v1/support/tickets").then((r) => r.data.tickets),
  get: (id: string) => httpClient.get<{ ticket: SupportTicket }>(`/api/v1/support/tickets/${id}`).then((r) => r.data.ticket),
  reply: (id: string, text: string) => httpClient.post<{ ticket: SupportTicket }>(`/api/v1/support/tickets/${id}/messages`, { text }).then((r) => r.data.ticket),
  admin: {
    summary: () => httpClient.get<{ summary: { open: number; unread: number } }>("/api/v1/support/admin/summary").then((r) => r.data.summary),
    list: (status: "active" | SupportStatus = "active") =>
      httpClient.get<{ tickets: SupportTicket[] }>(`/api/v1/support/admin/tickets?status=${status}`).then((r) => r.data.tickets),
    get: (id: string) => httpClient.get<{ ticket: SupportTicket }>(`/api/v1/support/admin/tickets/${id}`).then((r) => r.data.ticket),
    reply: (id: string, text: string) => httpClient.post<{ ticket: SupportTicket }>(`/api/v1/support/admin/tickets/${id}/reply`, { text }).then((r) => r.data.ticket),
    sendPhoto: (id: string, photo: ChatPhoto, text?: string, onProgress?: (f: number) => void) =>
      sendChatPhoto(`/api/v1/support/admin/tickets/${id}/images`, photo, text, onProgress),
    setStatus: (id: string, status: SupportStatus) =>
      httpClient.patch<{ ticket: SupportTicket }>(`/api/v1/support/admin/tickets/${id}`, { status }).then((r) => r.data.ticket),
  },
};

export interface ReviewState {
  mine: { rating: number; review: string; createdAt: string; locked: boolean } | null;
  canReview: boolean;
  reason: "ALREADY_REVIEWED" | "RIDE_NOT_FINISHED" | "RIDE_CANCELLED" | null;
}

export const reviewApi = {
  get: (rideId: string) => httpClient.get<ReviewState>(`/api/v1/rides/${rideId}/review`).then((r) => r.data),
  submit: (rideId: string, rating: number, review: string) =>
    httpClient.post<ReviewState>(`/api/v1/rides/${rideId}/review`, { rating, review }).then((r) => r.data),
};

/** Server message from an axios error, or a fallback. */
export const apiMessage = (e: any, fallback: string) => e?.response?.data?.message || fallback;
export const apiCode = (e: any): string | undefined => e?.response?.data?.code;
