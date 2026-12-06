/**
 * What the user sees when an in-app call can't be placed, with a direct
 * fallback: call their phone number (tel:) when we have it, otherwise message
 * them. Used by the call layer and every "Call" button.
 */
import { showAlert } from "@/components/modals/AppAlert";
import { openExternal, safePhone } from "@/services/security/safeParams";

export const CALL_UNAVAILABLE_TITLE = "In-app calling unavailable";
export const CALL_UNAVAILABLE_MESSAGE =
  "In-app calling unavailable — we couldn't reach the call service. Check your connection or call their phone number instead.";

export function showCallUnavailable({
  phone,
  peerName,
  onMessage,
  title = CALL_UNAVAILABLE_TITLE,
  message = "We couldn't reach the call service. Check your connection or call their phone number instead.",
}: {
  phone?: string | null;
  peerName?: string | null;
  onMessage?: (() => void) | null;
  title?: string;
  message?: string;
}) {
  const p = safePhone(phone);
  const buttons: { text: string; style?: "cancel" | "default" | "destructive"; onPress?: () => void }[] = [{ text: "Not now", style: "cancel" }];
  if (p) buttons.push({ text: "Call phone number", onPress: () => void openExternal(`tel:${p}`) });
  else if (onMessage) buttons.push({ text: `Message ${peerName || "them"}`, onPress: onMessage });
  showAlert(title, p || onMessage ? message : `${message.replace(/ or call their phone number instead\.?$/, ".")} We don't have their phone number.`, buttons as any);
}
