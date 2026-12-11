import httpClient from "@/services/api/httpClient";

export interface BirthdayStatus {
  /** Show the one-time "When's your birthday?" sheet now. */
  ask: boolean;
  birthday: { day: number; month: number } | null;
  isToday: boolean;
  /** Today's birthday code, if any. */
  voucher: { code: string; percent: number; maxDiscount: number | null; expiresAt: string } | null;
  offer: { percent: number; maxDiscount: number };
}

export const birthdayApi = {
  status: async (): Promise<BirthdayStatus> => (await httpClient.get("/api/v1/me/birthday")).data,
  save: async (day: number, month: number): Promise<BirthdayStatus> => (await httpClient.put("/api/v1/me/birthday", { day, month })).data,
  dismiss: async (): Promise<BirthdayStatus> => (await httpClient.post("/api/v1/me/birthday/dismiss")).data,
};
