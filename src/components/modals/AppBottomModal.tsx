/**
 * The one bottom-sheet wrapper for the app (see src/theme/modals.ts).
 * Blurred backdrop, themed surface, drag handle (swipe down to close),
 * safe-area padding, keyboard avoidance and consistent motion.
 *
 * Height: at most MODAL.maxHeightRatio (85%) of the screen. The body scrolls
 * (pass scroll={false} if the content brings its own ScrollView/FlatList), and
 * `footer` stays pinned below it so primary actions are always reachable.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/contexts/ThemeContext";
import { MODAL, modalColors } from "@/theme/modals";
import { MOTION } from "@/theme/animations";
import { BlurBackdrop } from "./BlurBackdrop";

export type AppBottomModalProps = {
  visible: boolean;
  onClose: () => void;
  children?: React.ReactNode;
  /** Tap outside / swipe down / Android back closes (default true). */
  dismissible?: boolean;
  /** Hide the drag handle. */
  hideHandle?: boolean;
  /** Extra style for the sheet surface. */
  style?: StyleProp<ViewStyle>;
  /** Called after the close animation finishes. */
  onClosed?: () => void;
  /** Wrap the body in a ScrollView (default true). Use false when the body has its own scroller. */
  scroll?: boolean;
  /** Pinned below the scrolling body (e.g. the primary action buttons). */
  footer?: React.ReactNode;
};

export function AppBottomModal({ visible, onClose, children, dismissible = true, hideHandle, style, onClosed, scroll = true, footer }: AppBottomModalProps) {
  const { isDark } = useTheme();
  const c = modalColors(isDark);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const slide = useRef(new Animated.Value(height)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      slide.setValue(height);
      Animated.parallel([
        Animated.spring(slide, { toValue: 0, ...MOTION.spring.sheet, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: MOTION.duration.enter, easing: MOTION.easing.out, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(slide, { toValue: height, duration: MOTION.duration.exit + 60, easing: MOTION.easing.in, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: MOTION.duration.exit, useNativeDriver: true }),
      ]).start(() => {
        setMounted(false);
        onClosed?.();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (dismissibleRef.current && (g.dy > 110 || g.vy > 1.1)) closeRef.current();
        else Animated.spring(drag, { toValue: 0, ...MOTION.spring.gentle, useNativeDriver: true }).start();
      },
    })
  ).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {
      if (dismissible) onClose();
    }}>
      <BlurBackdrop opacity={fade} onPress={dismissible ? onClose : undefined} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height" /* Android is edge-to-edge: the window no longer resizes for the keyboard */} style={s.fill} pointerEvents="box-none">
        <View style={s.fill} pointerEvents="box-none" />
        <Animated.View
          style={[
            s.sheet,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
              maxHeight: height * MODAL.maxHeightRatio,
              paddingBottom: MODAL.padding.bottom + insets.bottom,
              transform: [{ translateY: Animated.add(slide, drag) }],
            },
            style,
          ]}
        >
          {!hideHandle && (
            <View {...pan.panHandlers} style={s.handleZone} accessibilityLabel="Drag down to close">
              <View style={[s.handle, { backgroundColor: c.handle }]} />
            </View>
          )}
          {scroll ? (
            <ScrollView
              style={s.body}
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
          {footer ? <View style={s.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  sheet: {
    alignSelf: "stretch", // always the full screen width (Modal root), never a parent's width
    borderTopLeftRadius: MODAL.radius,
    borderTopRightRadius: MODAL.radius,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingHorizontal: MODAL.padding.x,
    paddingTop: MODAL.padding.top,
  },
  body: { flexGrow: 0, flexShrink: 1 },
  footer: { paddingTop: 12 },
  handleZone: { position: "absolute", top: 0, left: 0, right: 0, height: 26, alignItems: "center", zIndex: 2 },
  handle: { marginTop: MODAL.handle.top, width: MODAL.handle.width, height: MODAL.handle.height, borderRadius: 3 },
});
