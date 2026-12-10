/**
 * Themed replacement for Alert.alert — a bottom modal with title, message,
 * tone icon and stacked action buttons, over a blurred backdrop.
 *
 *   showAlert("Delete photo?", "This can't be undone.", [
 *     { text: "Cancel", style: "cancel" },
 *     { text: "Delete", style: "destructive", onPress: remove },
 *   ]);
 *
 * Same arguments as Alert.alert, so it works from components and plain
 * modules (e.g. permission helpers). <AppAlertHost/> is mounted once in the
 * root layout; alerts queue so none are lost.
 */
import React, { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, View, type AlertButton } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { modalColors, type ModalTone } from "@/theme/modals";
import { AppBottomModal } from "./AppBottomModal";

export type AppAlertOptions = {
  title: string;
  message?: string;
  tone?: ModalTone;
  icon?: keyof typeof Ionicons.glyphMap;
  buttons?: AlertButton[];
  /** Tap outside / swipe closes (runs the cancel button). Default true. */
  cancelable?: boolean;
  /** Called when dismissed without pressing a button (no cancel button). */
  onDismiss?: () => void;
};

type Listener = (a: AppAlertOptions) => void;
let listener: Listener | null = null;
const pending: AppAlertOptions[] = [];

const guessTone = (o: AppAlertOptions): ModalTone => {
  if (o.tone) return o.tone;
  if (o.buttons?.some((b) => b.style === "destructive")) return "danger";
  const t = `${o.title} ${o.message || ""}`.toLowerCase();
  if (/(error|failed|couldn't|could not|unable|denied|invalid|problem)/.test(t)) return "danger";
  if (/(success|done|sent|saved|copied|updated)/.test(t)) return "success";
  if (/(permission|allow|enable|warning|sure|confirm)/.test(t)) return "warning";
  return "info";
};

const TONE_ICON: Record<ModalTone, keyof typeof Ionicons.glyphMap> = {
  info: "information-circle",
  success: "checkmark-circle",
  warning: "alert-circle",
  danger: "close-circle",
};

/** Show a themed alert (object form). */
export function appAlert(options: AppAlertOptions) {
  if (listener) listener(options);
  else pending.push(options);
}

/** Drop-in replacement for Alert.alert(title, message, buttons, options). */
export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: { cancelable?: boolean; onDismiss?: () => void }
) {
  appAlert({ title, message, buttons, cancelable: options?.cancelable, onDismiss: options?.onDismiss });
}

export function AppAlertHost() {
  const { isDark, theme } = useTheme();
  const c = modalColors(isDark);
  const [queue, setQueue] = useState<AppAlertOptions[]>([]);
  const [visible, setVisible] = useState(false);
  const actionRef = useRef<(() => void) | undefined>(undefined);
  const current = queue[0];

  useEffect(() => {
    listener = (a) => setQueue((q) => [...q, a]);
    if (pending.length) setQueue((q) => [...q, ...pending.splice(0)]);
    return () => {
      listener = null;
    };
  }, []);

  useEffect(() => {
    if (current && !visible) setVisible(true);
  }, [current, visible]);

  if (!current) return null;

  const buttons: AlertButton[] = current.buttons?.length ? current.buttons : [{ text: "OK" }];
  const cancelBtn = buttons.find((b) => b.style === "cancel");
  const tone = guessTone(current);
  const toneColor = c.tone(tone);
  const cancelable = current.cancelable !== false;

  // Primary first (destructive/default), cancel last — the iOS sheet order.
  const ordered = [...buttons.filter((b) => b.style !== "cancel"), ...buttons.filter((b) => b.style === "cancel")];

  const choose = (b?: AlertButton) => {
    actionRef.current = b?.onPress ? () => b.onPress?.() : undefined;
    setVisible(false);
  };

  return (
    <AppBottomModal
      visible={visible}
      onClose={() => {
        if (!cancelable) return;
        if (cancelBtn) choose(cancelBtn);
        else {
          actionRef.current = current.onDismiss;
          setVisible(false);
        }
      }}
      dismissible={cancelable}
      // Buttons stay pinned under a long message.
      footer={
        <View style={s.actions}>
            {ordered.map((b, i) => {
              const isCancel = b.style === "cancel";
              const isDestructive = b.style === "destructive";
              const primary = !isCancel && i === 0;
              const bg = primary ? (isDestructive ? c.tone("danger") : theme.primary) : c.inner;
              const fg = primary ? "#FFFFFF" : isDestructive ? c.tone("danger") : theme.text;
              return (
                <Pressable
                  key={`${b.text}-${i}`}
                  onPress={() => choose(b)}
                  accessibilityRole="button"
                  accessibilityLabel={b.text}
                  style={({ pressed }) => [
                    s.btn,
                    { backgroundColor: bg, borderColor: primary ? bg : c.border, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <AppText size={15.5} weight={primary ? "semibold" : "medium"} color={fg}>
                    {b.text || "OK"}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
      }
      onClosed={() => {
        const run = actionRef.current;
        actionRef.current = undefined;
        setQueue((q) => q.slice(1));
        run?.();
      }}
    >
      <View style={[s.iconWrap, { backgroundColor: `${toneColor}1A` }]}>
        <Ionicons name={current.icon || TONE_ICON[tone]} size={26} color={toneColor} />
      </View>
      <AppText size={20} weight="bold" color={theme.text} style={{ marginBottom: 6 }}>
        {current.title}
      </AppText>
      {!!current.message && (
        <AppText size={14.5} color={theme.textSecondary} style={{ lineHeight: 21, marginBottom: 6 }}>
          {current.message}
        </AppText>
      )}
    </AppBottomModal>
  );
}

/** For code that must never fail silently before the host mounts. */
export const nativeAlert = Alert.alert;

const s = StyleSheet.create({
  iconWrap: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  actions: { gap: 10, marginTop: 18 },
  btn: { height: 54, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
});
