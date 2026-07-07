import {
  createSlice,
  createAsyncThunk,
  PayloadAction,
  UnknownAction,
} from "@reduxjs/toolkit";
import axiosInstance from "../axiosInstance";
import { UserProfile } from "../User/userSlice";

/* ================= TYPES & INTERFACES ================= */

interface Message {
  _id: string;
  senderId: string;
  receiverId: string;
  content: string;
  timestamp: string;
  message?: any;
}

interface MessagesState {
  supportMessages: Message[];
  rideMessages: Message[];
  incomingUserProfile: UserProfile | null;
  supportStatus: "idle" | "loading" | "succeeded" | "failed";
  rideStatus: "idle" | "loading" | "succeeded" | "failed";
  incomingStatus: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
}

const initialState: MessagesState = {
  supportMessages: [],
  rideMessages: [],
  incomingUserProfile: null,
  supportStatus: "idle",
  rideStatus: "idle",
  incomingStatus: "idle",
  error: null,
};

interface ThunkConfig {
  rejectValue: string;
}

/* ================= ASYNC THUNKS ================= */

export const getUserProfileIncoming = createAsyncThunk<
  UserProfile,
  void,
  ThunkConfig
>("messages/getUserProfileIncoming", async (_, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.get(
      "/api/user/get-user-receiving-rides-details"
    );
    return response.data as UserProfile;
  } catch (error: any) {
    return rejectWithValue(
      error.response?.data?.message || "Failed to fetch user profile"
    );
  }
});

export const fetchMessagesForUser = createAsyncThunk<
  Message[],
  void,
  ThunkConfig
>("messages/fetchMessagesForUser", async (_, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.get(
      "/api/chat/support/messages/customer/"
    );
    return response.data as Message[];
  } catch (error: any) {
    return rejectWithValue(
      error.response?.data?.message || "Failed to fetch support messages"
    );
  }
});

export const fetchDriverCustomerMessages = createAsyncThunk<
  Message[],
  string,
  ThunkConfig
>(
  "messages/fetchDriverCustomerMessages",
  async (groupId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(
        `/api/chat/driver/rides/messages/${groupId}`
      );
      return response.data as Message[];
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch ride messages"
      );
    }
  }
);

/* ================= SLICE ================= */

const messagesSlice = createSlice({
  name: "messages",
  initialState,
  reducers: {
    clearRideMessages: (state) => {
      state.rideMessages = [];
      state.rideStatus = "idle";
    },
  },
  extraReducers: (builder) => {
    builder
      /* --- Specific Cases --- */
      .addCase(getUserProfileIncoming.pending, (state) => {
        state.incomingStatus = "loading";
      })
      .addCase(
        getUserProfileIncoming.fulfilled,
        (state, action: PayloadAction<UserProfile>) => {
          state.incomingStatus = "succeeded";
          state.incomingUserProfile = action.payload;
        }
      )
      .addCase(getUserProfileIncoming.rejected, (state, action) => {
        state.incomingStatus = "failed";
        state.error = action.payload as string;
      })

      .addCase(fetchMessagesForUser.pending, (state) => {
        state.supportStatus = "loading";
      })
      .addCase(
        fetchMessagesForUser.fulfilled,
        (state, action: PayloadAction<Message[]>) => {
          state.supportStatus = "succeeded";
          state.supportMessages = action.payload;
        }
      )
      .addCase(fetchMessagesForUser.rejected, (state, action) => {
        state.supportStatus = "failed";
        state.error = action.payload as string;
      })

      .addCase(fetchDriverCustomerMessages.pending, (state) => {
        state.rideStatus = "loading";
      })
      .addCase(
        fetchDriverCustomerMessages.fulfilled,
        (state, action: PayloadAction<Message[]>) => {
          state.rideStatus = "succeeded";
          state.rideMessages = action.payload;
        }
      )
      .addCase(fetchDriverCustomerMessages.rejected, (state, action) => {
        state.rideStatus = "failed";
        state.error = action.payload as string;
      });
  },
});

export const { clearRideMessages } = messagesSlice.actions;
export default messagesSlice.reducer;
