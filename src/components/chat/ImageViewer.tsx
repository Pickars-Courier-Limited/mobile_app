/** Full-screen photo viewer with pinch-to-zoom (iOS) and tap-to-close. */
import React from "react";
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

const { width, height } = Dimensions.get("window");

export function ImageViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const [loading, setLoading] = React.useState(true);

  return (
    <Modal visible={!!uri} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <View style={styles.backdrop}>
        <ScrollView
          contentContainerStyle={styles.center}
          maximumZoomScale={4}
          minimumZoomScale={1}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          <Pressable onPress={onClose}>
            {uri && (
              <Image
                source={{ uri }}
                style={styles.image}
                resizeMode="contain"
                onLoadStart={() => setLoading(true)}
                onLoadEnd={() => setLoading(false)}
              />
            )}
          </Pressable>
        </ScrollView>
        {loading && <ActivityIndicator style={StyleSheet.absoluteFill} color="#fff" size="large" />}
        <Pressable onPress={onClose} style={styles.close} hitSlop={12} accessibilityLabel="Close photo">
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.96)" },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center" },
  image: { width, height: height * 0.8 },
  close: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : (StatusBar.currentHeight ?? 24) + 12,
    right: 18,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
});
