import type { RequestStatus } from "../auth/auth.types";
import type { UserProfile } from "../user/user.types";

export interface SupportMessage {
  _id: string;
  senderId: string;
  receiverId: string;
  content: string;
  timestamp: string;
  message?: unknown;
  [key: string]: unknown;
}

export interface RideChatMessage {
  uuid?: string;
  user?: unknown;
  message: string;
  sender: string;
  status?: string;
  timestamp: string;
  groupId?: string;
  [key: string]: unknown;
}

/** GET /api/chat/driver/rides/messages/:groupId */
export interface RideMessagesResponse {
  status?: number;
  messages?: RideChatMessage[];
  [key: string]: unknown;
}

export interface MessagesState {
  supportMessages: SupportMessage[];
  rideMessages: RideChatMessage[];
  incomingUserProfile: UserProfile | null;
  supportStatus: RequestStatus;
  rideStatus: RequestStatus;
  incomingStatus: RequestStatus;
  error: string | null;
}
