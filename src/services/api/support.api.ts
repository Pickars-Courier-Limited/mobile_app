import httpClient from "./httpClient";

export type SupportCategory = "report_ride" | "support" | "complaint";
export type SupportStatus = "open" | "answered" | "resolved" | "closed";

export interface SupportMessage {
  _id?: string;
  from: "user" | "admin" | "system";
  senderName?: string;
  text: string;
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

export const supportApi = {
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
