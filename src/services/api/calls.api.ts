import httpClient from "@/services/api/httpClient";

export interface CallLogEntry {
  id: string;
  rideId: string | null;
  direction: "incoming" | "outgoing";
  /** Incoming and never answered. */
  missed: boolean;
  answered: boolean;
  /** Seconds talked. */
  duration: number;
  reason: string;
  startedAt: string;
  peer: { role: "customer" | "rider" | "support"; id?: string | null; name: string; avatar: string | null } | null;
  rideState: "active" | "pending" | "ended" | "cancelled" | "unknown" | null;
  /** finding_rider | picking_up | in_transit | delivered | cancelled | deleted */
  rideStage?: string | null;
  /** Only while the ride is still on (not ended, not cancelled). */
  canCallBack: boolean;
}

export const callsApi = {
  list: async (): Promise<CallLogEntry[]> => (await httpClient.get("/api/v1/calls")).data?.calls ?? [],
};
