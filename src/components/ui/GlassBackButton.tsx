/**
 * Round Liquid Glass back button — the same material as the floating Home
 * map controls. Keeps any positioning from `style` (absolute, margins);
 * the glass supplies the background, rim and shadow.
 */
import React from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { LiquidGlassButton } from "@/components/ui/LiquidGlass";

export function GlassBackButton({
  onPress,
  style,
  size = 42,
  icon = "chevron-back",
  color,
  label = "Go back",
}: {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  size?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
  label?: string;
}) {
  const router = useRouter();
  const { theme } = useTheme();
  const flat = (StyleSheet.flatten(style) || {}) as ViewStyle;
  // Keep layout/position from the old style, drop its look.
  const { backgroundColor: _bg, borderColor: _bc, borderWidth: _bw, width, height, borderRadius: _br, padding: _p, ...layout } = flat;
  const d = typeof width === "number" ? Math.max(width, 36) : size;
  return (
    <LiquidGlassButton
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[layout, { width: d, height: typeof height === "number" ? Math.max(height, 36) : d, borderRadius: d / 2, alignItems: "center", justifyContent: "center" }]}
    >
      <Ionicons name={icon} size={Math.round(d * 0.48)} color={color ?? theme.text} />
    </LiquidGlassButton>
  );
}

/** Round glass icon button (e.g. Call in the chat header). */
export function GlassIconButton({
  icon,
  onPress,
  color,
  size = 42,
  label,
  style,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
  size?: number;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  return (
    <LiquidGlassButton
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }, style]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.45)} color={color ?? theme.text} />
    </LiquidGlassButton>
  );
}
