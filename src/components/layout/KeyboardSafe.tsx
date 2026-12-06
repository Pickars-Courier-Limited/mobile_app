/**
 * Keeps inputs and send/submit buttons above the keyboard on iOS and Android.
 * iOS: "padding"; Android: "height". `offset` = height of anything fixed above
 * this view that isn't part of it (usually 0 when it wraps the screen body).
 */
import React from "react";
import { KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from "react-native";

type Props = { children: React.ReactNode; offset?: number; style?: StyleProp<ViewStyle> };

export function KeyboardSafe({ children, offset = 0, style }: Props) {
  return (
    <KeyboardAvoidingView
      style={[{ flex: 1 }, style]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? offset : 0}
    >
      {children}
    </KeyboardAvoidingView>
  );
}
