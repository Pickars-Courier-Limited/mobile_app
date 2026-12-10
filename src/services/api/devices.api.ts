import httpClient from "@/services/api/httpClient";

export interface SignedInDevice {
  id: string;
  platform: "ios" | "android" | "web" | null;
  name: string | null;
  model: string | null;
  appVersion: string | null;
  signedInAt: string;
  lastSeenAt: string;
  /** The phone you're holding. */
  current: boolean;
}

export const devicesApi = {
  list: async (): Promise<SignedInDevice[]> => (await httpClient.get("/api/v1/devices")).data?.devices ?? [],
  signOut: async (id: string) => (await httpClient.delete(`/api/v1/devices/${id}`)).data,
  signOutOthers: async (): Promise<number> => (await httpClient.post("/api/v1/devices/sign-out-others")).data?.signedOut ?? 0,
};
