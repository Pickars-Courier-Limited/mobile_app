/**
 * Live Activity push-token registration.
 *
 * Two token kinds, both uploaded here (see the module's Swift docs):
 *   • update token      — one per running activity; lets the server update or
 *                         end THAT card. Registered with its ride id.
 *   • push-to-start     — one per app (iOS 17.2+); lets the server start a
 *                         card when the app isn't running at all.
 */
import httpClient from "./httpClient";
import { ENDPOINTS } from "./endpoints";

export interface RegisterActivityTokenPayload {
  /** Ride `_id`, or the local draft id. */
  orderRef: string;
  kind: "draft" | "delivery";
  token: string;
  environment: "development" | "production";
}

export const liveActivityApi = {
  /** Upload (or refresh) the update token for one activity. */
  registerToken: async (payload: RegisterActivityTokenPayload) => {
    const { data } = await httpClient.post(ENDPOINTS.liveActivity.registerToken, payload);
    return data;
  },

  /** Upload the app-wide push-to-start token. */
  registerStartToken: async (payload: { token: string; environment: "development" | "production" }) => {
    const { data } = await httpClient.post(ENDPOINTS.liveActivity.registerStartToken, payload);
    return data;
  },

  /**
   * Tell the server to stop pushing to this activity (the user dismissed the
   * card, or the app ended it locally). Without this the server keeps paying
   * for pushes Apple throws away.
   */
  releaseToken: async (orderRef: string) => {
    const { data } = await httpClient.post(ENDPOINTS.liveActivity.release, { orderRef });
    return data;
  },
};
