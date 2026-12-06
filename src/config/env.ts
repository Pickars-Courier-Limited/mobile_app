import Constants from "expo-constants";

/**
 * API base URL, resolved in this order:
 *  1. EXPO_PUBLIC_API_URL (set it in .env / EAS env for each build profile)
 *  2. In development: the same machine Metro is running on, port 5200
 *     (so the phone always reaches your Mac without hard-coding an IP)
 *  3. Production fallback
 */
const PRODUCTION_API_URL = "https://pickurps-server.onrender.com";
const DEV_API_PORT = 5200;

const devHostUrl = (): string | null => {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as any).expoGoConfig?.debuggerHost ??
    (Constants as any).manifest2?.extra?.expoClient?.hostUri;
  const host = hostUri?.split(":")[0];
  return host ? `http://${host}:${DEV_API_PORT}` : null;
};

const candidateUrl: string =
  process.env.EXPO_PUBLIC_API_URL ||
  (__DEV__ ? devHostUrl() : null) ||
  PRODUCTION_API_URL;

/**
 * Release builds only ever talk to https:// (tokens, OTPs, locations and
 * payment data must never travel in clear text). http:// is allowed in
 * development builds only (your local server).
 */
export const BaseUrl: string =
  !__DEV__ && !/^https:\/\//i.test(candidateUrl) ? PRODUCTION_API_URL : candidateUrl.replace(/\/$/, "");

export const WEB_BASE_URL = "https://www.pickars.com";

if (__DEV__) console.log(`🌐 API base URL: ${BaseUrl}`);
