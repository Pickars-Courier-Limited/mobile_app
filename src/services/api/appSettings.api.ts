import httpClient from "./httpClient";
import type { InAppCallSwitches } from "@/services/calls/inAppCallSettings";

type AdminSettings = { inAppCalls: InAppCallSwitches; canToggleInAppCalls: boolean };

export const appSettingsApi = {
  getAdmin: () => httpClient.get<AdminSettings>("/api/v1/app-settings/admin").then((r) => r.data),
  setInAppCalls: (patch: Partial<InAppCallSwitches>) =>
    httpClient
      .put<{ inAppCalls: InAppCallSwitches }>("/api/v1/app-settings/in-app-calls", patch)
      .then((r) => r.data),
};
