import React from "react";
import { Redirect } from "expo-router";

/**
 * Placeholder route (the file was empty, which expo-router reports as a
 * missing default export). Sends anyone who lands here back to the profile.
 */
export default function NotificationsScreen() {
  return <Redirect href="/(sidebar)/profile" />;
}
