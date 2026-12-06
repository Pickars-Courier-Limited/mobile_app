import { configureStore } from "@reduxjs/toolkit";
import { rootReducer } from "./rootReducer";
export { resetSession } from "./rootReducer";

export const store = configureStore({
  reducer: rootReducer,
});

export type RootState = ReturnType<typeof rootReducer>;
export type AppStore = typeof store;
export type AppDispatch = typeof store.dispatch;

export default store;
