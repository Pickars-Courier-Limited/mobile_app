import httpClient from "./httpClient";

export interface AdminRider {
  id: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  imageUrl: string | null;
  plateNumber: string;
  NIN: string;
  NINverified: boolean;
  vehicleType: string;
  vehicleName: string;
  vehicleColor: string;
  online: boolean;
  suspended: boolean;
  /** Only verified riders get offered rides. */
  verified: boolean;
  suspendedReason: string;
  rating: number;
  ratings: number;
  deliveries?: number;
  createdAt: string;
}
export interface AdminCustomer {
  id: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  imageUrl: string | null;
  suspended: boolean;
  suspendedReason: string;
  createdAt: string;
}
export type EditFields = { firstName?: string; lastName?: string; phoneNumber?: string; imageUrl?: string };
export interface RiderEditReq {
  id: string;
  status: "requested" | "granted" | "submitted" | "approved" | "rejected" | "denied" | "expired" | "cancelled";
  reason: string;
  before: EditFields | null;
  proposed: EditFields | null;
  applied: EditFields | null;
  windowEndsAt: string | null;
  note: string;
  createdAt: string;
  rider: { id: string; name: string; phoneNumber: string | null; imageUrl: string | null };
}

const msg = (e: any) => e?.response?.data?.message || "Something went wrong. Try again.";
const go = async <T,>(p: Promise<any>, pick: (d: any) => T): Promise<T> => {
  try {
    return pick((await p).data);
  } catch (e) {
    throw new Error(msg(e));
  }
};

export const adminPeopleApi = {
  riders: (q = "", status = "") => go(httpClient.get("/api/v1/admin/riders", { params: { q, status } }), (d) => ({ list: d.riders as AdminRider[], total: d.total as number })),
  rider: (id: string) => go(httpClient.get(`/api/v1/admin/riders/${id}`), (d) => d.rider as AdminRider),
  addRider: (f: Partial<AdminRider>) => go(httpClient.post("/api/v1/admin/riders", f), (d) => d.rider as AdminRider),
  updateRider: (id: string, f: Partial<AdminRider>) => go(httpClient.put(`/api/v1/admin/riders/${id}`, f), (d) => d.rider as AdminRider),
  deleteRider: (id: string) => go(httpClient.delete(`/api/v1/admin/riders/${id}`), () => true),
  suspendRider: (id: string, on: boolean, reason = "") => go(httpClient.post(`/api/v1/admin/riders/${id}/${on ? "suspend" : "unsuspend"}`, { reason }), () => on),
  customers: (q = "", status = "") => go(httpClient.get("/api/v1/admin/customers", { params: { q, status } }), (d) => ({ list: d.customers as AdminCustomer[], total: d.total as number })),
  suspendCustomer: (id: string, on: boolean, reason = "") => go(httpClient.post(`/api/v1/admin/customers/${id}/${on ? "suspend" : "unsuspend"}`, { reason }), () => on),
  edits: (status = "open") => go(httpClient.get("/api/v1/admin/rider-edits", { params: { status } }), (d) => d.requests as RiderEditReq[]),
  grant: (id: string) => go(httpClient.post(`/api/v1/admin/rider-edits/${id}/grant`), (d) => d.request),
  deny: (id: string, note = "") => go(httpClient.post(`/api/v1/admin/rider-edits/${id}/deny`, { note }), (d) => d.request),
  approve: (id: string, changes?: EditFields) => go(httpClient.post(`/api/v1/admin/rider-edits/${id}/approve`, { changes }), (d) => d.request),
  reject: (id: string, note = "") => go(httpClient.post(`/api/v1/admin/rider-edits/${id}/reject`, { note }), (d) => d.request),
};
