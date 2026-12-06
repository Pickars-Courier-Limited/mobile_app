/**
 * Pickars motion guide — the one place for animation timing.
 *
 *  - Entrances: fade + a small upward settle, 220–260 ms, ease-out. Never
 *    bouncy, never slow; content must be readable on the first frame.
 *  - Lists/sections: stagger 40 ms per item, capped so long lists don't drag.
 *  - Press: scale to 0.97 with a quick spring, back on release.
 *  - Sheets: spring in, timing out (out is always faster than in).
 *  All animations use the native driver (opacity/transform only).
 */
import React, { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

export const MOTION = {
  duration: {
    instant: 120,
    fast: 180,
    enter: 240,
    exit: 180,
    sheet: 280,
  },
  distance: {
    /** Upward settle for page/section entrances (px). */
    settle: 10,
    sheet: 40,
  },
  stagger: {
    step: 40,
    max: 280,
  },
  easing: {
    out: Easing.bezier(0.22, 1, 0.36, 1), // easeOutQuint-ish: quick start, soft landing
    inOut: Easing.bezier(0.65, 0, 0.35, 1),
    in: Easing.bezier(0.55, 0, 1, 0.45),
  },
  spring: {
    /** Buttons, chips. */
    press: { speed: 40, bounciness: 0 },
    /** Pills, sheets, cards settling in. */
    gentle: { tension: 120, friction: 16 },
    /** Larger surfaces (modals). */
    sheet: { tension: 90, friction: 15 },
  },
  pressScale: 0.97,
} as const;

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => {
    reduceMotion = !!v;
  })
  .catch(() => undefined);
AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v: boolean) => {
  reduceMotion = !!v;
});
export const prefersReducedMotion = () => reduceMotion;

/** Delay for the n-th item of a staggered group. */
export const staggerDelay = (index: number) => Math.min(index * MOTION.stagger.step, MOTION.stagger.max);

/**
 * Fade + upward settle on mount. Returns an animated style to spread on an
 * Animated.View.
 */
export function useEntrance(delay = 0, distance: number = MOTION.distance.settle) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const a = Animated.timing(v, {
      toValue: 1,
      duration: MOTION.duration.enter,
      delay,
      easing: MOTION.easing.out,
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [v, delay]);
  return {
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  };
}

/** Wraps children in a subtle fade-in-up entrance. */
export function FadeInUp({
  children,
  delay = 0,
  index,
  distance,
  style,
  pointerEvents,
}: {
  children?: React.ReactNode;
  delay?: number;
  /** Position in a list — adds a staggered delay. */
  index?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: ViewStyle["pointerEvents"];
}) {
  const a = useEntrance(delay + (index != null ? staggerDelay(index) : 0), distance);
  return React.createElement(Animated.View, { style: [style, a], pointerEvents }, children);
}

/** Scale-on-press values for any pressable. */
export function usePressScale(to: number = MOTION.pressScale) {
  const scale = useRef(new Animated.Value(1)).current;
  const spring = (v: number) => Animated.spring(scale, { toValue: v, ...MOTION.spring.press, useNativeDriver: true }).start();
  return {
    scale,
    onPressIn: () => spring(to),
    onPressOut: () => spring(1),
    style: { transform: [{ scale }] },
  };
}

/** Pressable with the standard subtle press scale. */
export function PressableScale({
  style,
  children,
  scaleTo,
  ...rest
}: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; scaleTo?: number; children?: React.ReactNode }) {
  const p = usePressScale(scaleTo);
  return React.createElement(
    Animated.View,
    { style: [p.style] },
    React.createElement(
      Pressable,
      {
        ...rest,
        style,
        onPressIn: (e: any) => {
          p.onPressIn();
          rest.onPressIn?.(e);
        },
        onPressOut: (e: any) => {
          p.onPressOut();
          rest.onPressOut?.(e);
        },
      },
      children
    )
  );
}
