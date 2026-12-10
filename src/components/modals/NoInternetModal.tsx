import { themedSheet, tc, tbg } from "@/theme/themedSheet";
import React from "react";
import {
  View,
  Modal,
  StyleSheet,
  ScrollView,
  Platform,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";

interface NoInternetModalProps {
  visible: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onClose?: () => void;
}

// Same brand tokens used across the app (header, delivery screen CTA, etc.)
const ACCENT = "#FF0000";
const ACCENT_DIM = "rgba(255,0,0,0.071)";
const INK_CARD = "#111111";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

function useBrandColors(isDark: boolean) {
  return {
    bg: isDark ? "#000000" : "#FFFFFF",
    surface: isDark ? "#121212" : "#F4F4F4",
    surfaceAlt: isDark ? "#121212" : "#F4F4F4",
    border: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
    textPrimary: isDark ? "#FFFFFF" : "#111111",
    textMuted: isDark ? "#8E8E93" : "#666666",
    accent: ACCENT,
    accentDim: ACCENT_DIM,
  };
}

const NoInternetModal: React.FC<NoInternetModalProps> = ({
  visible,
  isRetrying,
  onRetry,
  onClose,
}) => {
  const { isDark, theme } = useTheme();
  const colors = useBrandColors(isDark);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <BlurView
          intensity={35}
          tint={"dark"}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.dimLayer} pointerEvents="none" />

        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <View style={styles.grabber} />

          {onClose && (
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={18} color={tc(colors.textMuted)} />
            </TouchableOpacity>
          )}

          <ScrollView style={styles.body} bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.headerRow}>
            <View
              style={[styles.iconBubble, { backgroundColor: tbg(colors.accentDim, "accentDim") }]}
            >
              <Ionicons name="cloud-offline" size={22} color={tc(colors.accent)} />
            </View>
            <View style={{ flex: 1, }}>
              <AppText
                size={10}
                weight="bold"
                color={tc(colors.accent)}
                style={[styles.monoText, { letterSpacing: 1.5 }]}
              >
                CONNECTION
              </AppText>
              <AppText size={18} weight="bold" color={tc(colors.textPrimary)}>
                No Internet Connection
              </AppText>
            </View>
          </View>

          <AppText
            size={13}
            color={tc(colors.textMuted)}
            style={{ lineHeight: 20, marginTop: 14, marginBottom: 24 }}
          >
            Please check your internet connection and try again. We'll pick up
            right where you left off.
          </AppText>
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.9}
            disabled={isRetrying}
            onPress={onRetry}
            style={{
              borderRadius: RADIUS.pill,
              overflow: "hidden",
              marginTop: 12,
              marginBottom: Platform.OS === "android" ? 64 : 16,
            }}
          >
            <LinearGradient
              colors={[INK_CARD, "#000000"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.ctaBar}
            >
              <LinearGradient
                colors={["#ff0000", ACCENT]}
                style={styles.ctaCircle}
              >
                <Ionicons
                  name={isRetrying ? "sync" : "refresh"}
                  size={17}
                  color={tc("#FFFFFF")}
                />
              </LinearGradient>
              <AppText
                size={15}
                weight="bold"
                color={tc("#FFFFFF")}
                style={{ flex: 1, marginLeft: 12 }}
              >
                {isRetrying ? "Checking..." : "Retry Connection"}
              </AppText>
              <View style={styles.ctaCircleOutline}>
                <Ionicons name="arrow-forward" size={16} color={tc("#000")} />
              </View>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = themedSheet({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  dimLayer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  sheet: {
    maxHeight: "85%",
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
  },
  body: { flexGrow: 0, flexShrink: 1 },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(120,120,128,0.3)",
    marginBottom: 14,
  },
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12 
  },
  iconBubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  monoText: {
    fontFamily: MONO,
  },
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingLeft: 8,
    paddingRight: 8,
    height: 62,
  },
  ctaCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  ctaCircleOutline: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
});

export default NoInternetModal;
