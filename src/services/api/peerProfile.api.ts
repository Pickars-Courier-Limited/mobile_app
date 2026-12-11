import httpClient from "@/services/api/httpClient";

/** Brief profile of the other person on a ride (no phone, email or address). */
export interface PeerProfile {
  role: "rider" | "customer";
  name: string;
  avatar: string | null;
  /** null when an admin has hidden driver ratings. */
  rating: { average: number; count: number } | null;
  deliveries: number;
  memberSince: string | null;
  verified?: boolean;
  vehicle?: { type: string | null; name: string | null; color: string | null; plate: string | null };
}

export const peerProfileApi = {
  forRide: async (rideId: string): Promise<PeerProfile> => (await httpClient.get(`/api/v1/peer-profile/${rideId}`)).data.profile,
  forPerson: async (id: string): Promise<PeerProfile> => (await httpClient.get(`/api/v1/peer-profile/person/${id}`)).data.profile,
};
