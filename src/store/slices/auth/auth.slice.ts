import { createSlice, isFulfilled, isPending, isRejected, type PayloadAction } from "@reduxjs/toolkit";
import {
  authThunks,
  deleteAccount,
  loginUser,
  registerUser,
  verifyAccount,
} from "./auth.thunks";
import type { AuthResponse, AuthState } from "./auth.types";

const initialState: AuthState = {
  user: null,
  token: null,
  status: "idle",
  error: null,
};

const setSession = (state: AuthState, action: PayloadAction<AuthResponse>) => {
  state.user = action.payload.user;
  state.token = action.payload.token;
};

const clearSession = (state: AuthState) => {
  state.user = null;
  state.token = null;
  state.status = "idle";
  state.error = null;
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    /** Clears the in-memory session. Persisted tokens are cleared by authStorage / AuthContext. */
    logout: clearSession,
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.fulfilled, setSession)
      .addCase(registerUser.fulfilled, setSession)
      .addCase(verifyAccount.fulfilled, setSession)
      .addCase(deleteAccount.fulfilled, clearSession)
      // Status tracking is scoped to this slice's own thunks only.
      .addMatcher(isPending(...authThunks), (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addMatcher(isFulfilled(...authThunks), (state) => {
        if (state.status === "loading") state.status = "succeeded";
      })
      .addMatcher(isRejected(...authThunks), (state, action) => {
        state.status = "failed";
        state.error = action.payload?.message || "An unexpected error occurred";
      });
  },
});

export const { logout } = authSlice.actions;
export default authSlice.reducer;
