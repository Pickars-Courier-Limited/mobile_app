import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  fetchDriverCustomerMessages,
  fetchMessagesForUser,
  getUserProfileIncoming,
} from "./messages.thunks";
import type { MessagesState, RideChatMessage } from "./messages.types";

const initialState: MessagesState = {
  supportMessages: [],
  rideMessages: [],
  incomingUserProfile: null,
  supportStatus: "idle",
  rideStatus: "idle",
  incomingStatus: "idle",
  error: null,
};

const messagesSlice = createSlice({
  name: "messages",
  initialState,
  reducers: {
    clearRideMessages(state) {
      state.rideMessages = [];
      state.rideStatus = "idle";
    },
    /** Appends a live ride chat message received over the socket. */
    rideMessageReceived(state, action: PayloadAction<RideChatMessage>) {
      state.rideMessages.push(action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(getUserProfileIncoming.pending, (state) => {
        state.incomingStatus = "loading";
      })
      .addCase(getUserProfileIncoming.fulfilled, (state, action) => {
        state.incomingStatus = "succeeded";
        state.incomingUserProfile = action.payload;
      })
      .addCase(getUserProfileIncoming.rejected, (state, action) => {
        state.incomingStatus = "failed";
        state.error = action.payload ?? null;
      })

      .addCase(fetchMessagesForUser.pending, (state) => {
        state.supportStatus = "loading";
      })
      .addCase(fetchMessagesForUser.fulfilled, (state, action) => {
        state.supportStatus = "succeeded";
        state.supportMessages = action.payload;
      })
      .addCase(fetchMessagesForUser.rejected, (state, action) => {
        state.supportStatus = "failed";
        state.error = action.payload ?? null;
      })

      .addCase(fetchDriverCustomerMessages.pending, (state) => {
        state.rideStatus = "loading";
      })
      .addCase(fetchDriverCustomerMessages.fulfilled, (state, action) => {
        state.rideStatus = "succeeded";
        state.rideMessages = action.payload?.messages ?? [];
      })
      .addCase(fetchDriverCustomerMessages.rejected, (state, action) => {
        state.rideStatus = "failed";
        state.error = action.payload ?? null;
      });
  },
});

export const { clearRideMessages, rideMessageReceived } = messagesSlice.actions;
export default messagesSlice.reducer;
