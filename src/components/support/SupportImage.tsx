/**
 * Photos inside support chats: a thumbnail bubble (keeps the photo's shape,
 * loading + retry states) and a full-screen viewer (tap / pinch on iOS).
 */
import React, { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StatusBar, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";

export function ChatImage({ uri, onPress, mine }: { uri: string; onPress: () => void; mine?: boolean }) {
  const { theme, isDark } = useTheme();
  const [ratio, setRatio] = useState(4 / 3);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const width = 220;
  const height = Math.max(120, Math.min(300, width / ratio));

  return (
    <Pressable
      onPress={state === "error" ? () => (setState("loading"), setAttempt((a) => a + 1)) : onPress}
      style={{ width, height, borderRadius: 14, overflow: "hidden", backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)" }}
      accessibilityRole="imagebutton"
      accessibilityLabel={state === "error" ? "Photo didn't load. Tap to retry" : "Photo. Tap to view full size"}
    >
      <Image
        key={attempt}
        source={{ uri }}
        style={{ width: "100%", height: "100%" }}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={150}
        onLoad={(e: any) => {
          const w = e?.source?.width;
          const h = e?.source?.height;
          if (w && h) setRatio(w / h);
          setState("ok");
        }}
        onError={() => setState("error")}
      />
      {state !== "ok" && (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 6 }}>
          {state === "loading" ? (
            <ActivityIndicator color={mine ? theme.onPrimary : theme.muted} />
          ) : (
            <>
              <Ionicons name="refresh" size={20} color={theme.muted} />
              <AppText size={12} color={theme.muted}>
                Tap to retry
              </AppText>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}

export function ImageViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={!!uri} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.96)" }}>
        {!!uri && (
          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center" }}
          >
            <Pressable onPress={onClose} accessibilityLabel="Close photo">
              <Image source={{ uri }} style={{ width, height: height * 0.8 }} contentFit="contain" cachePolicy="memory-disk" />
            </Pressable>
          </ScrollView>
        )}
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{ position: "absolute", top: insets.top + 10, right: 16, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" }}
        >
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}
