import httpClient from "./httpClient";
import { ENDPOINTS } from "./endpoints";
import type { RideMessagesResponse, SupportMessage } from "@/store/slices/messages/messages.types";

export const messagesApi = {
  getSupportMessages: () =>
    httpClient.get<SupportMessage[]>(ENDPOINTS.chat.supportMessages).then((r) => r.data),
  getRideMessages: (groupId: string) =>
    httpClient.get<RideMessagesResponse>(ENDPOINTS.chat.rideMessages(groupId)).then((r) => r.data),
};
