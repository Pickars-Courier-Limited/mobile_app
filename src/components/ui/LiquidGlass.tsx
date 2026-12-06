/**
 * Apple "Liquid Glass" surfaces for controls floating over the map.
 *
 *  - iOS 26+: the real system material (expo-glass-effect GlassView), which
 *    refracts the map, reacts to touch and follows the app theme.
 *  - Older iOS: a frosted system-chrome blur (expo-blur) with a specular
 *    top highlight and a light rim, so it still reads as glass.
 *  - Android: blur over Google Maps' surface isn't reliable, so a translucent
 *    frosted fill with the same highlight + rim is used instead.
 */
import React from "react";
import { Platform, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useTheme } from "@/contexts/ThemeContext";

let nativeGlass = false;
try {
  nativeGlass = Platform.OS === "ios" && isLiquidGlassAvailable();
} catch {
  nativeGlass = false;
}

type GlassProps = {
  style?: StyleProp<ViewStyle>;
  /** Corner radius of the glass (defaults to the style's borderRadius or 22). */
  radius?: number;
  /** Lets the native glass react to touches (iOS 26). */
  interactive?: boolean;
  /** Optional colour tint, e.g. the brand red at low strength. */
  tint?: string;
  /** Drop the shadow (for stacked "ghost" layers). */
  flat?: boolean;
  children?: React.ReactNode;
  pointerEvents?: ViewStyle["pointerEvents"];
};

const radiusOf = (style: StyleProp<ViewStyle>, fallback: number) => {
  const flat = StyleSheet.flatten(style) as ViewStyle | undefined;
  return typeof flat?.borderRadius === "number" ? flat.borderRadius : fallback;
};

/** The glass material layers (absolute, clipped to `radius`). */
function GlassLayers({ radius, interactive, tint }: { radius: number; interactive?: boolean; tint?: string }) {
  const { isDark } = useTheme();
  const clip = [StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" as const }];

  if (nativeGlass) {
    return (
      <View style={clip} pointerEvents="none">
        <GlassView
          style={StyleSheet.absoluteFill}
          glassEffectStyle="regular"
          isInteractive={interactive}
          colorScheme={isDark ? "dark" : "light"}
          tintColor={tint}
        />
      </View>
    );
  }

  const highlight = isDark ? ["rgba(255,255,255,0.16)", "rgba(255,255,255,0)"] : ["rgba(255,255,255,0.75)", "rgba(255,255,255,0)"];
  return (
    <View style={clip} pointerEvents="none">
      {Platform.OS === "ios" ? (
        <>
          <BlurView style={StyleSheet.absoluteFill} intensity={isDark ? 60 : 70} tint={isDark ? "systemChromeMaterialDark" : "systemChromeMaterialLight"} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? "rgba(18,18,18,0.35)" : "rgba(255,255,255,0.35)" }]} />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? "rgba(18,18,18,0.82)" : "rgba(255,255,255,0.80)" }]} />
      )}
      {!!tint && <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />}
      {/* specular sheen across the top half */}
      <LinearGradient colors={highlight as any} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.6 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Light rim around the glass edge (fallback only — native glass draws its own). */
function Rim({ radius }: { radius: number }) {
  const { isDark } = useTheme();
  if (nativeGlass) return null;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radius,
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderColor: isDark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.9)",
        },
      ]}
    />
  );
}

const useGlassShadow = (flat?: boolean): ViewStyle => {
  const { isDark } = useTheme();
  if (flat) return {};
  // CSS boxShadow is drawn from the border radius, so it works on a see-through
  // glass view. (shadow* props on a transparent view make iOS re-render the
  // shadow from the content every frame — the "cannot calculate shadow
  // efficiently" warning — and Android elevation needs a solid background.)
  return { boxShadow: isDark ? "0px 8px 18px rgba(0,0,0,0.45)" : "0px 8px 18px rgba(0,0,0,0.14)" };
};

/** A static glass container (pills, cards). */
export function LiquidGlass({ style, radius, interactive, tint, flat, children, pointerEvents }: GlassProps) {
  const r = radius ?? radiusOf(style, 22);
  const shadow = useGlassShadow(flat);
  return (
    <View style={[{ borderRadius: r }, shadow, style, { backgroundColor: "transparent", borderWidth: 0 }]} pointerEvents={pointerEvents}>
      <GlassLayers radius={r} interactive={interactive} tint={tint} />
      <Rim radius={r} />
      {children}
    </View>
  );
}

/** A pressable glass control (round buttons, tappable cards). */
export function LiquidGlassButton({
  style,
  radius,
  tint,
  flat,
  children,
  ...press
}: Omit<PressableProps, "style" | "children"> & GlassProps) {
  const r = radius ?? radiusOf(style, 22);
  const shadow = useGlassShadow(flat);
  return (
    <Pressable
      {...press}
      style={({ pressed }) => [
        { borderRadius: r },
        shadow,
        style,
        { backgroundColor: "transparent", borderWidth: 0, transform: [{ scale: pressed && !nativeGlass ? 0.96 : 1 }] },
      ]}
    >
      <GlassLayers radius={r} interactive tint={tint} />
      <Rim radius={r} />
      {children as React.ReactNode}
    </Pressable>
  );
}

export const hasNativeLiquidGlass = () => nativeGlass;
