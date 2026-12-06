import { useTheme } from "@/contexts/ThemeContext";
import { themedSheet, tc, tbg, tbd } from "@/theme/themedSheet";
/** Photo inside a chat bubble: rounded thumbnail, upload/loading state, tap to view. */
import React, { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface Props {
  uri: string;
  uploading?: boolean;
  failed?: boolean;
  onPress: () => void;
  onRetry?: () => void;
}

export function ChatImageBubble({ uri, uploading, failed, onPress, onRetry }: Props) {
  useTheme(); // re-render when the theme changes
  const [loading, setLoading] = useState(true);

  return (
    <Pressable
      onPress={failed ? onRetry : onPress}
      disabled={uploading}
      style={styles.wrap}
      accessibilityRole="imagebutton"
      accessibilityLabel={failed ? "Photo failed to send. Tap to retry" : "Open photo"}
    >
      <Image
        source={{ uri }}
        style={styles.image}
        resizeMode="cover"
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
      />
      {(uploading || loading) && !failed && (
        <View style={styles.overlay}>
          <ActivityIndicator color={tc("#fff")} />
        </View>
      )}
      {failed && (
        <View style={styles.overlay}>
          <Ionicons name="refresh" size={26} color={tc("#fff")} />
        </View>
      )}
    </Pressable>
  );
}

const styles = themedSheet({
  wrap: { width: 220, height: 220, borderRadius: 14, overflow: "hidden", backgroundColor: "rgba(0,0,0,0.08)" },
  image: { width: "100%", height: "100%" },
  overlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
});
