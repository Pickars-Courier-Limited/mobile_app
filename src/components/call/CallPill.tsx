/**
 * Floating Liquid Glass pill for a minimized call. The WebRTC/CallKit session
 * keeps running in CallProvider; this is only a compact view of it.
 * Tap → back to the full call screen. Drag it up or down out of the way.
 */
import React, { useEffect, useRef, useState } from "react";
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { CallState } from "@/services/call/callTypes";
import { useTheme } from "@/contexts/ThemeContext";
import { LiquidGlass } from "@/components/ui/LiquidGlass";
import { MOTION } from "@/theme/animations";

const fmt = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = String(Math.floor((t % 3600) / 60)).padStart(2, "0");
  const s = String(t % 60).padStart(2, "0");
  return h ? `${h}:${m}:${s}` : `${m}:${s}`;
};

const initials = (n?: string | null) =>
  (n || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

export function CallPill({
  call,
  onExpand,
  onToggleMute,
  onHangup,
}: {
  call: CallState;
  onExpand: () => void;
  onToggleMute: () => void;
  onHangup: (source?: string) => void;
}) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [, tick] = useState(0);
  const live = call.phase === "active";

  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [live]);

  // entrance + drag
  const enter = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, ...MOTION.spring.gentle, useNativeDriver: true }).start();
  }, [enter]);

  const maxY = height - insets.top - insets.bottom - 140;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 6,
      onPanResponderMove: (_e, g) => dragY.setValue(Math.min(Math.max(offset.current + g.dy, 0), maxY)),
      onPanResponderRelease: (_e, g) => {
        offset.current = Math.min(Math.max(offset.current + g.dy, 0), maxY);
        dragY.setValue(offset.current);
      },
    })
  ).current;

  const name = call.peer?.name || (call.peer?.role === "rider" ? "Your rider" : "Customer");
  const sub = live
    ? call.connectedAt
      ? fmt(Date.now() - call.connectedAt)
      : "00:00"
    : call.phase === "connecting"
      ? "Connecting…"
      : "Ringing…";
  const green = isDark ? "#22C55E" : "#16A34A";

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        s.dock,
        { top: insets.top + 6 },
        {
          opacity: enter,
          transform: [
            { translateY: Animated.add(dragY, enter.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] })) },
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        },
      ]}
      {...pan.panHandlers}
    >
      <LiquidGlass style={s.pill} radius={30} interactive>
        <Pressable onPress={onExpand} style={s.body} accessibilityRole="button" accessibilityLabel={`Return to call with ${name}`}>
          <View style={[s.avatarRing, { borderColor: live ? green : "transparent" }]}>
            {call.peer?.avatar ? (
              <Image source={{ uri: call.peer.avatar }} style={s.avatar} />
            ) : (
              <View style={[s.avatar, { backgroundColor: theme.primary, alignItems: "center", justifyContent: "center" }]}>
                <Text style={s.initials}>{initials(name)}</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[s.name, { color: theme.text }]} numberOfLines={1}>
              {name}
            </Text>
            <View style={s.subRow}>
              <View style={[s.dot, { backgroundColor: live ? green : theme.muted }]} />
              <Text style={[s.sub, { color: theme.textSecondary }]}>
                {sub}
                {call.muted ? "  ·  Muted" : ""}
              </Text>
            </View>
          </View>
        </Pressable>

        <Pressable
          onPress={onToggleMute}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={call.muted ? "Unmute" : "Mute"}
          style={({ pressed }) => [
            s.round,
            { backgroundColor: call.muted ? theme.text : isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.06)", opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons name={call.muted ? "mic-off" : "mic"} size={18} color={call.muted ? theme.background : theme.text} />
        </Pressable>
        <Pressable
          onPress={() => onHangup("call pill")}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="End call"
          style={({ pressed }) => [s.round, { backgroundColor: theme.primary, marginLeft: 8, opacity: pressed ? 0.85 : 1 }]}
        >
          <Ionicons name="call" size={17} color="#FFFFFF" style={{ transform: [{ rotate: "135deg" }] }} />
        </Pressable>
      </LiquidGlass>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  dock: { position: "absolute", left: 12, right: 12, zIndex: 9999, elevation: 30 },
  pill: { flexDirection: "row", alignItems: "center", height: 60, paddingLeft: 8, paddingRight: 10, borderRadius: 30 },
  body: { flex: 1, flexDirection: "row", alignItems: "center", height: "100%" },
  avatarRing: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  avatar: { width: 38, height: 38, borderRadius: 19 },
  initials: { color: "#FFFFFF", fontFamily: "Lufga-SemiBold", fontSize: 14 },
  name: { fontFamily: "Lufga-SemiBold", fontSize: 14.5 },
  subRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  sub: { fontFamily: "Lufga-Medium", fontSize: 12, fontVariant: ["tabular-nums"] },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
