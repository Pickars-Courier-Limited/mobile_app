/**
 * App toast: a floating card that drops in under the status bar.
 * Coloured icon badge, title + message, a thin countdown line, and it goes
 * away on its own, on tap, or when swiped up.
 */
import React, { useEffect, useRef } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/contexts/ThemeContext";

export const TOAST_MS = 3600;

interface ToastProps {
  message: string;
  type: "success" | "error";
  title?: string;
  description?: string;
  onHide?: () => void;
}

const Toast: React.FC<ToastProps> = ({ message, type, title, description, onHide }) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-160)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.94)).current;
  const life = useRef(new Animated.Value(1)).current;
  const gone = useRef(false);

  const hide = () => {
    if (gone.current) return;
    gone.current = true;
    Animated.parallel([
      Animated.timing(y, { toValue: -160, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => onHide?.());
  };

  useEffect(() => {
    Animated.parallel([
      Animated.spring(y, { toValue: 0, damping: 16, stiffness: 180, mass: 0.8, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, damping: 14, stiffness: 200, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
    Animated.timing(life, { toValue: 0, duration: TOAST_MS, easing: Easing.linear, useNativeDriver: true }).start();
    const t = setTimeout(hide, TOAST_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
      onPanResponderMove: (_, g) => y.setValue(Math.min(g.dy, 12)),
      onPanResponderRelease: (_, g) => {
        if (g.dy < -24 || g.vy < -0.4) hide();
        else Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const ok = type === "success";
  const accent = ok ? "#16A34A" : "#EF4444";
  const ink = isDark ? "#FFFFFF" : "#0F0F10";
  const sub = isDark ? "rgba(255,255,255,0.68)" : "rgba(15,15,16,0.62)";

  return (
    <Animated.View
      {...pan.panHandlers}
      style={[
        s.wrap,
        { top: insets.top + (Platform.OS === "android" ? 10 : 6), opacity: fade, transform: [{ translateY: y }, { scale }] },
      ]}
    >
      <Pressable onPress={hide} accessibilityRole="alert" accessibilityLabel={`${title || (ok ? "Done" : "Something went wrong")}. ${message}`}>
        <View style={[s.card, { borderColor: isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.06)" }]}>
          <BlurView
            style={StyleSheet.absoluteFill}
            intensity={60}
            tint={isDark ? "dark" : "light"}
            blurMethod="dimezisBlurViewSdk31Plus"
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? "rgba(28,28,30,0.72)" : "rgba(255,255,255,0.80)" }]} />
          <View style={s.row}>
            <View style={[s.icon, { backgroundColor: accent }]}>
              <Ionicons name={ok ? "checkmark" : "close"} size={13} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.title, { color: ink }]} numberOfLines={1}>
                {title || (ok ? "Done" : "Something went wrong")}
              </Text>
              {message ? (
                <Text style={[s.msg, { color: sub }]} numberOfLines={2}>
                  {message}
                </Text>
              ) : null}
              {description ? <Text style={[s.msg, { color: sub }]}>{description}</Text> : null}
            </View>
          </View>
          <Animated.View style={[s.bar, { backgroundColor: accent, opacity: 0.55, transform: [{ scaleX: life }] }]} />
        </View>
      </Pressable>
    </Animated.View>
  );
};

const s = StyleSheet.create({
  wrap: {
    position: "absolute",
    alignSelf: "center",
    left: 28,
    right: 28,
    zIndex: 99999,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  card: { borderRadius: 18, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 12, paddingRight: 14, paddingVertical: 10 },
  icon: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 14, fontFamily: "Lufga-SemiBold", letterSpacing: -0.1 },
  msg: { fontSize: 12.5, lineHeight: 17, fontFamily: "Lufga-Regular", marginTop: 1 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, transformOrigin: "left" },
});

export default Toast;
