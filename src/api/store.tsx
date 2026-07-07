import { configureStore } from "@reduxjs/toolkit";
import authSlice from "../api/auth/auth.slice";
import userSlice from "./User/userSlice";
import riderReducer from "./Rides/Rides";

export const store = configureStore({
  reducer: {
    authReducer: authSlice,
    userReducer: userSlice,
    riderReducer: riderReducer,
    // messagesReducer: messagesReducer,
    // messages: messagesReducer,
  },
});

// Define RootState and AppDispatch types
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;
