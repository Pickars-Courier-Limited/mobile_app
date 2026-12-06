import { createEntityAdapter } from "@reduxjs/toolkit";
import type { Ride } from "./rides.types";

export const ridesAdapter = createEntityAdapter<Ride, string>({
  selectId: (ride) => ride._id,
});
