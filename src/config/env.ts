import Constants from "expo-constants";

/**
 * API base URL.
 *  - Release builds (store / TestFlight / internal): PRODUCTION_API_URL from
 *    ./apiUrl.ts — edit that one line and publish with `eas update` (OTA).
 *  - Development: EXPO_PUBLIC_API_URL if set, else the machine Metro runs on,
 *    port 5200 (so the phone reaches your local server without an IP).
 */
import { PRODUCTION_API_URL } from "./apiUrl";
const DEV_API_PORT = 5200;

const devHostUrl = (): string | null => {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as any).expoGoConfig?.debuggerHost ??
    (Constants as any).manifest2?.extra?.expoClient?.hostUri;
  const host = hostUri?.split(":")[0];
  return host ? `http://${host}:${DEV_API_PORT}` : null;
};

const candidateUrl: string = __DEV__
  ? process.env.EXPO_PUBLIC_API_URL || devHostUrl() || PRODUCTION_API_URL
  : PRODUCTION_API_URL;

/**
 * Release builds only ever talk to https:// (tokens, OTPs, locations and
 * payment data must never travel in clear text). http:// is allowed in
 * development builds only (your local server).
 */
// export const BaseUrl: string =
//   !__DEV__ && !/^https:\/\//i.test(candidateUrl) ? PRODUCTION_API_URL : candidateUrl.replace(/\/$/, "");

export const BaseUrl: string = PRODUCTION_API_URL; // dev builds use the live server too (was: local server in dev)
export const WEB_BASE_URL = "https://www.pickars.com";
/** The live server, for the admin Server card. */
export const PRODUCTION_API_URL_FOR_ADMIN = PRODUCTION_API_URL;

if (__DEV__) console.log(`🌐 API base URL: ${BaseUrl}`);
