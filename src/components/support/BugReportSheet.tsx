/**
 * "Report a bug" sheet (opened by a double shake). Themed, max 85% height,
 * scrollable, with the send button pinned in the footer.
 *
 * Attached automatically: current screen, app version/build, device (model,
 * OS, network, timezone) and the last 25 breadcrumbs (screens + failed API
 * calls — endpoint and status only). The screenshot is optional: the preview
 * has a switch so it can be left out if something private is visible.
 */
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { Bug, ChevronDown, ChevronUp, ImageOff } from "lucide-react-native";
import { AppBottomModal } from "@/components/modals/AppBottomModal";
import { AppText } from "@/components/texts/AppText";
import { Field, PillButton, Toggle } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/contexts/ToastContext";
import { supportApi } from "@/services/api/support.api";
import { getDeviceInfo, type DeviceInfo } from "@/services/device/deviceInfo";
import { getBreadcrumbs, type Breadcrumb } from "@/services/diagnostics/breadcrumbs";

type Props = {
  visible: boolean;
  onClose: () => void;
  screen: string;
  screenshotUri: string | null;
  app?: "customer" | "driver";
  onTurnOff?: () => void;
  /** Shake → screenshot attached by default; opened from Settings → off by default. */
  attachByDefault?: boolean;
};

export function BugReportSheet({ visible, onClose, screen, screenshotUri, attachByDefault = true, app = "customer", onTurnOff }: Props) {
  const { theme, isDark } = useTheme();
  const toast = useToast();
  const [text, setText] = useState("");
  const [attachShot, setAttachShot] = useState(true);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [crumbs, setCrumbs] = useState<Breadcrumb[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setText("");
    setError(null);
    setAttachShot(!!screenshotUri && attachByDefault);
    setShowDetails(false);
    setCrumbs(getBreadcrumbs());
    getDeviceInfo().then(setDevice).catch(() => setDevice(null));
  }, [visible, screenshotUri, attachByDefault]);

  const details = useMemo(
    () => [
      ["Screen", screen || "Unknown"],
      ["App version", device ? `${device.appVersion}${device.buildNumber ? ` (${device.buildNumber})` : ""}` : "…"],
      ["Device", device ? [device.brand, device.modelName].filter(Boolean).join(" ") || "Unknown" : "…"],
      ["System", device ? `${device.osName ?? ""} ${device.osVersion ?? ""}`.trim() : "…"],
      ["Network", device?.networkType ?? "…"],
      ["Timezone", device?.timezone ?? "…"],
      ["Recent activity", `${crumbs.length} event${crumbs.length === 1 ? "" : "s"} (screens & failed requests)`],
    ],
    [screen, device, crumbs.length],
  );

  const send = async () => {
    if (text.trim().length < 3) {
      setError("Tell us briefly what went wrong.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { deviceId: _omit, ...dev } = device ?? ({} as DeviceInfo); // the device id is not needed by support
      const ticket = await supportApi.bugReport(
        text.trim(),
        { app, screen, appVersion: device?.appVersion, buildNumber: device?.buildNumber, device: dev, breadcrumbs: crumbs },
        attachShot ? screenshotUri : null,
      );
      onClose();
      toast.addToast(`We've got it — reference ${ticket.ticketCode}. Thank you!`, "success", "Bug report sent");
    } catch (e: any) {
      setError(e?.message || "Couldn't send the report. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const card = { backgroundColor: theme.surface, borderColor: theme.border };

  return (
    <AppBottomModal
      visible={visible}
      onClose={onClose}
      footer={
        <View>
          <PillButton title={busy ? "Sending…" : "Send report"} onPress={send} loading={busy} />
          {!!onTurnOff && (
            <Pressable onPress={onTurnOff} hitSlop={8} style={{ alignSelf: "center", marginTop: 12 }} accessibilityRole="button">
              <AppText size={12.5} color={theme.muted}>
                Turn off shake to report
              </AppText>
            </Pressable>
          )}
        </View>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: theme.primarySoft }}>
          <Bug size={18} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText size={20} weight="bold" color={theme.text}>
            Report a bug
          </AppText>
          <AppText size={13} color={theme.muted}>
            Tell us what went wrong — we'll attach details that help us fix it.
          </AppText>
        </View>
      </View>

      <Field
        value={text}
        onChangeText={setText}
        placeholder="What happened? What did you expect?"
        multiline
        maxLength={1400}
        style={{ minHeight: 96, textAlignVertical: "top", marginTop: 16 }}
        error={error}
      />

      {/* screenshot */}
      <View style={[{ borderRadius: 16, borderWidth: 1, padding: 12, marginTop: 4 }, card]}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <AppText size={14} weight="semibold" color={theme.text}>
              Attach screenshot
            </AppText>
            <AppText size={12} color={theme.muted}>
              {screenshotUri ? (attachShot ? "Attached — turn off if it shows anything private." : "Not attached — turn on to include it.") : "No screenshot could be taken on this screen."}
            </AppText>
          </View>
          <Toggle value={attachShot && !!screenshotUri} onValueChange={setAttachShot} disabled={!screenshotUri} />
        </View>
        {screenshotUri ? (
          <View style={{ marginTop: 12 }}>
            <Image
              source={{ uri: screenshotUri }}
              style={{ width: "100%", height: 220, borderRadius: 12, backgroundColor: isDark ? "#000" : "#EEE", opacity: attachShot ? 1 : 0.35 }}
              contentFit="contain"
              accessibilityLabel={attachShot ? "Screenshot preview, will be sent" : "Screenshot preview, won't be sent"}
            />
            {!attachShot && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
                <ImageOff size={16} color={theme.muted} />
                <AppText size={12.5} color={theme.muted}>
                  Screenshot won't be sent.
                </AppText>
              </View>
            )}
          </View>
        ) : null}
      </View>

      {/* diagnostics */}
      <View style={[{ borderRadius: 16, borderWidth: 1, marginTop: 12, overflow: "hidden" }, card]}>
        <Pressable
          onPress={() => setShowDetails((v) => !v)}
          style={{ flexDirection: "row", alignItems: "center", padding: 12 }}
          accessibilityRole="button"
          accessibilityLabel="What we'll send"
        >
          <AppText size={14} weight="semibold" color={theme.text} style={{ flex: 1 }}>
            What we'll send
          </AppText>
          {showDetails ? <ChevronUp size={16} color={theme.muted} /> : <ChevronDown size={16} color={theme.muted} />}
        </Pressable>
        {showDetails && (
          <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
            {details.map(([k, v]) => (
              <View key={k} style={{ flexDirection: "row", paddingVertical: 4 }}>
                <AppText size={12.5} color={theme.muted} style={{ width: 112 }}>
                  {k}
                </AppText>
                <AppText size={12.5} color={theme.text} style={{ flex: 1 }} numberOfLines={2}>
                  {v}
                </AppText>
              </View>
            ))}
            <AppText size={11.5} color={theme.muted} style={{ marginTop: 6 }}>
              Never included: passwords, tokens, messages, payment details or your contacts.
            </AppText>
          </View>
        )}
      </View>
    </AppBottomModal>
  );
}
