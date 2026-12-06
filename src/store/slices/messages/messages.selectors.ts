import type { RootState } from "@/store";

export const selectSupportMessages = (state: RootState) => state.messages.supportMessages;
export const selectRideMessages = (state: RootState) => state.messages.rideMessages;
export const selectIncomingUserProfile = (state: RootState) => state.messages.incomingUserProfile;
export const selectSupportStatus = (state: RootState) => state.messages.supportStatus;
export const selectRideMessagesStatus = (state: RootState) => state.messages.rideStatus;
export const selectMessagesError = (state: RootState) => state.messages.error;
