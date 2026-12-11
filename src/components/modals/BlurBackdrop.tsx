/** Blurred + lightly dimmed backdrop used behind every sheet and modal. */
import React from "react";
import { Animated, Pressable, StyleSheet } from "react-native";
import { BlurView } from "expo-blur";
import { useTheme } from "@/contexts/ThemeContext";
import { modalColors } from "@/theme/modals";

export function BlurBackdrop({
  onPress,
  opacity,
  dismissLabel = "Close",
}: {
  onPress?: () => void;
  /** Animated 0→1 value driving the fade (defaults to fully visible). */
  opacity?: Animated.Value | Animated.AnimatedInterpolation<number>;
  dismissLabel?: string;
}) {
  const { isDark } = useTheme();
  const c = modalColors(isDark);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: opacity ?? 1 }]}>
      <BlurView style={StyleSheet.absoluteFill} intensity={c.blur} tint={c.blurTint} blurMethod="dimezisBlurViewSdk31Plus" />
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={onPress ? dismissLabel : undefined}
      />
    </Animated.View>
  );
}
