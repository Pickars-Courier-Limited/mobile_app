import React, { useEffect, useRef, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Modal,
  useWindowDimensions,
} from "react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";

const INK = "#17140F";
const ACCENT = "#ff0000";

const RADIUS = { lg: 16 };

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
  const { height: SCREEN_HEIGHT } = useWindowDimensions();
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 70,
          friction: 12,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: SCREEN_HEIGHT,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, SCREEN_HEIGHT]);

  if (!mounted) return null;

  const cancelBorder = isDark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.14)";

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onRequestClose}
    >
      <TouchableWithoutFeedback onPress={onRequestClose}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(0,0,0,0.65)", opacity: backdropOpacity },
          ]}
        />
      </TouchableWithoutFeedback>

      <Animated.View
        style={[
          styles.bottomModalContainer,
          { transform: [{ translateY: slideAnim }] },
        ]}
      >
        <View
          style={[
            styles.bottomModal,
            { backgroundColor: isDark ? "#1C1C1E" : "#FFFFFF" },
          ]}
        >
          <View style={styles.tearRow}>
            {Array.from({ length: 10 }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.tearDash,
                  {
                    backgroundColor: isDark
                      ? "rgba(255,255,255,0.22)"
                      : "rgba(0,0,0,0.16)",
                  },
                ]}
              />
            ))}
          </View>

          {!!eyebrow && (
            <AppText
              size={11}
              weight="bold"
              color={danger ? ACCENT : theme.gray}
              style={{ letterSpacing: 1.5, marginBottom: 10 }}
            >
              {eyebrow}
            </AppText>
          )}

          <AppText
            size={20}
            weight="bold"
            color={theme.text}
            style={{ marginBottom: 8 }}
          >
            {title}
          </AppText>

          {!!message && (
            <AppText
              size={15}
              color={theme.gray}
              style={{ textAlign: "center", marginBottom: 32, lineHeight: 22 }}
            >
              {message}
            </AppText>
          )}

          <View style={styles.modalButtons}>
            {!hideCancel && (
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.cancelButton,
                  { borderColor: cancelBorder },
                ]}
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
              style={[
                styles.modalButton,
                { backgroundColor: danger ? ACCENT : INK },
              ]}
              onPress={onConfirm}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
            >
              <AppText size={16} weight="medium" color="#fff">
                {confirmLabel}
              </AppText>
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bottomModalContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  bottomModal: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 48,
    alignItems: "center",
  },
  tearRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginBottom: 22,
  },
  tearDash: {
    width: 5,
    height: 3,
    borderRadius: 1.5,
    marginHorizontal: 2.5,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  modalButton: {
    flex: 1,
    height: 56,
    borderRadius: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelButton: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
  },
});
