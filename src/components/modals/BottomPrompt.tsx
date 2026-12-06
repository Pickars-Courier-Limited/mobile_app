/**
 * Confirm / info prompt sheet. Built on AppBottomModal, so it shares the
 * blurred backdrop, surface, handle and motion with every other sheet.
 */
import React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { AppBottomModal } from "./AppBottomModal";
import { modalColors } from "@/theme/modals";

export type BottomPromptProps = {
  visible: boolean;
  onRequestClose: () => void;
  eyebrow?: string;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  /** Hide the cancel button entirely — useful for a plain "OK" success sheet */
  hideCancel?: boolean;
};

export function BottomPrompt({
  visible,
  onRequestClose,
  eyebrow,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  danger = false,
  onConfirm,
  hideCancel = false,
}: BottomPromptProps) {
  const { theme, isDark } = useTheme();
  const c = modalColors(isDark);
  const confirmBg = danger ? c.tone("danger") : theme.primary;

  return (
    <AppBottomModal visible={visible} onClose={onRequestClose}>
      <View style={styles.body}>
        {!!eyebrow && (
          <AppText size={11} weight="bold" color={danger ? c.tone("danger") : theme.textSecondary} style={{ letterSpacing: 1.5, marginBottom: 10 }}>
            {eyebrow}
          </AppText>
        )}

        <AppText size={20} weight="bold" color={theme.text} style={{ marginBottom: 8, textAlign: "center" }}>
          {title}
        </AppText>

        {!!message && (
          <AppText size={15} color={theme.textSecondary} style={{ textAlign: "center", marginBottom: 28, lineHeight: 22 }}>
            {message}
          </AppText>
        )}

        <View style={styles.modalButtons}>
          {!hideCancel && (
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: c.inner, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth }]}
              onPress={onRequestClose}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
            >
              <AppText size={16} weight="medium" color={theme.text}>
                {cancelLabel}
              </AppText>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.modalButton, { backgroundColor: confirmBg }]}
            onPress={onConfirm}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel={confirmLabel}
          >
            <AppText size={16} weight="medium" color="#FFFFFF">
              {confirmLabel}
            </AppText>
          </TouchableOpacity>
        </View>
      </View>
    </AppBottomModal>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", paddingTop: 4 },
  modalButtons: { flexDirection: "row", gap: 12, width: "100%" },
  modalButton: { flex: 1, height: 56, borderRadius: 32, justifyContent: "center", alignItems: "center" },
});
