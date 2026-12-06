import { createAsyncThunk } from "@reduxjs/toolkit";
import { messagesApi } from "@/services/api/messages.api";
import { userApi } from "@/services/api/user.api";
import { getErrorMessage } from "@/services/api/errors";
import type { UserProfile } from "../user/user.types";
import type { RideMessagesResponse, SupportMessage } from "./messages.types";

type MessagesThunkConfig = { rejectValue: string };

export const getUserProfileIncoming = createAsyncThunk<UserProfile, void, MessagesThunkConfig>(
  "messages/getUserProfileIncoming",
  async (_, { rejectWithValue }) => {
    try {
      return await userApi.getReceivingRidesDetails();
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to fetch user profile"));
    }
  }
);

export const fetchMessagesForUser = createAsyncThunk<SupportMessage[], void, MessagesThunkConfig>(
  "messages/fetchMessagesForUser",
  async (_, { rejectWithValue }) => {
    try {
      return await messagesApi.getSupportMessages();
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to fetch support messages"));
    }
  }
);

export const fetchDriverCustomerMessages = createAsyncThunk<
  RideMessagesResponse,
  string,
  MessagesThunkConfig
>("messages/fetchDriverCustomerMessages", async (groupId, { rejectWithValue }) => {
  try {
    return await messagesApi.getRideMessages(groupId);
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, "Failed to fetch ride messages"));
  }
});
