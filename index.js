/**
 * App entry (replaces "main": "expo-router/entry").
 *
 * ANDROID ONLY: when an FCM data push arrives while the app is killed,
 * expo-task-manager boots this JS bundle *headless*: the entry file runs, but
 * no React tree is rendered, so expo-router never evaluates src/app/_layout.tsx.
 * The notification background task and Notifee's background handler used to
 * be registered only from src/app/_layout.tsx, so they did not exist in that
 * headless run and the incoming call never showed. Loading them here makes
 * them exist in every launch, headless or not.
 *
 * iOS: this file does exactly what "expo-router/entry" did before. The
 * Platform check is inlined at build time, so the iOS bundle skips the
 * Android block and src/app/_layout.tsx still loads these modules as before.
 */
import { Platform } from "react-native";

if (Platform.OS === "android") {
  require("./src/utils/secureLogging"); // keep: release builds never log tokens/OTPs/phones
  require("./src/services/push/notificationHandler"); // background task, Notifee handlers, channels
}

require("expo-router/entry");
