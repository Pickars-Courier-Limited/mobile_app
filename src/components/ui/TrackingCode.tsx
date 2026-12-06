/**
 * Order tracking code chip with one-tap copy ("PK-7A9X2M" ⧉ → "Copied!").
 * Older rides without a code fall back to a stable code from the ride id.
 */
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { MOTION } from "@/theme/animations";

export const trackingCodeOf = (ride: any): string | null => {
  if (!ride) return null;
  if (ride.trackingCode) return String(ride.trackingCode);
  const id = ride._id || ride.id;
  return id ? `PK-${String(id).slice(-6).toUpperCase()}` : null;
};

type Variant = "default" | "compact";

export function TrackingCode({
  code,
  ride,
  variant = "default",
  label = "Tracking code",
  onDark = false,
  style,
}: {
  code?: string | null;
  ride?: any;
  variant?: Variant;
  /** Sits on a dark card in both themes (white text). */
  onDark?: boolean;
  label?: string | null;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  const value = code || trackingCodeOf(ride);
  const [copied, setCopied] = useState(false);
  const flash = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  if (!value) return null;

  const fg = onDark ? "#FFFFFF" : theme.text;
  const sub = onDark ? "rgba(255,255,255,0.68)" : theme.textSecondary;
  const bg = onDark ? "rgba(255,255,255,0.12)" : theme.surface;
  const border = onDark ? "rgba(255,255,255,0.16)" : theme.border;
  const ok = "#16A34A";

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(value);
    } catch {
      return;
    }
    setCopied(true);
    flash.setValue(0);
    Animated.timing(flash, { toValue: 1, duration: MOTION.duration.fast, easing: MOTION.easing.out, useNativeDriver: true }).start();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Pressable
      onPress={copy}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${label || "Tracking code"} ${value.split("").join(" ")}. Copy`}
      style={({ pressed }) => [
        variant === "compact" ? s.compact : s.chip,
        { backgroundColor: bg, borderColor: border, opacity: pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {!!label && variant !== "compact" && <Text style={[s.label, { color: sub }]}>{label}</Text>}
      <Text style={[variant === "compact" ? s.codeSm : s.code, { color: fg }]} selectable>
        {value}
      </Text>
      <View style={s.iconBox}>
        {copied ? (
          <Animated.View style={{ flexDirection: "row", alignItems: "center", gap: 3, opacity: flash, transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
            <Ionicons name="checkmark-circle" size={14} color={ok} />
            <Text style={[s.copied, { color: ok }]}>Copied!</Text>
          </Animated.View>
        ) : (
          <Ionicons name="copy-outline" size={14} color={sub} />
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  compact: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: { fontFamily: "Lufga-Regular", fontSize: 11.5 },
  code: { fontFamily: "Lufga-SemiBold", fontSize: 14, letterSpacing: 0.6, fontVariant: ["tabular-nums"] },
  codeSm: { fontFamily: "Lufga-SemiBold", fontSize: 12, letterSpacing: 0.4 },
  iconBox: { minWidth: 16, alignItems: "flex-end" },
  copied: { fontFamily: "Lufga-Medium", fontSize: 11.5 },
});
