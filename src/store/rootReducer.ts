import { combineReducers, type UnknownAction } from "@reduxjs/toolkit";
import { authReducer } from "./slices/auth";
import { userReducer } from "./slices/user";
import { ridesReducer } from "./slices/rides";
import { messagesReducer } from "./slices/messages";

const appReducer = combineReducers({
  auth: authReducer,
  user: userReducer,
  rides: ridesReducer,
  messages: messagesReducer,
});

/** Dispatch on logout to drop every slice back to its initial state. */
export const SESSION_RESET = "session/reset";
export const resetSession = (): UnknownAction => ({ type: SESSION_RESET });

export const rootReducer: typeof appReducer = (state, action) =>
  appReducer(action.type === SESSION_RESET ? undefined : state, action);
