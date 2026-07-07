import { useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  Dimensions,
  Animated,
  Easing,
  Pressable,
} from "react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "../texts/AppText";
import { StatusBar } from "expo-status-bar";

const { width, height } = Dimensions.get("window");

const AnimationRiderMap = () => {
  const { theme, isDark, toggleTheme } = useTheme();

  const pathAnim = useRef(new Animated.Value(0)).current;
  const contentFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(contentFade, {
      toValue: 1,
      duration: 1000,
      useNativeDriver: true,
    }).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(pathAnim, {
          toValue: 1,
          duration: 4000,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(pathAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const riderX = pathAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [width * 0.05, width * 0.7, width * 0.45],
  });

  const riderY = pathAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [height * 0.35, height * 0.2, height * 0.08],
  });

  return (
    <View style={styles.heroContainer}>
      <StatusBar />
      <View style={styles.phoneBody}>
        {/* Map Background */}
        <View style={styles.mapCanvas}>
          {[...Array(12)].map((_, i) => (
            <View key={`v-${i}`} style={[styles.gridLineV, { left: i * 40 }]} />
          ))}
          {[...Array(10)].map((_, i) => (
            <View key={`h-${i}`} style={[styles.gridLineH, { top: i * 40 }]} />
          ))}

          {/* Destination Point */}
          <View
            style={[
              styles.destinationNode,
              { top: height * 0.05, left: width * 0.45 },
            ]}
          >
            <View style={styles.pingCircle} />
          </View>

          {/* Animated Rider */}
          <Animated.View
            style={[
              styles.riderMarker,
              {
                transform: [{ translateX: riderX }, { translateY: riderY }],
              },
            ]}
          >
            <View style={styles.riderCore}>
              <View style={styles.riderHelm} />
              <View style={styles.riderBody} />
            </View>
            <View style={styles.riderShadow} />
          </Animated.View>
        </View>

        {/* UI Overlay */}
        <View style={styles.phoneGlass}>
          <View style={styles.topBar}>
            <AppText
              color="rgba(255,255,255,0.4)"
              size={10}
              style={{ letterSpacing: 2 }}
            >
              PICKARS DISPATCH RIDERS
            </AppText>
          </View>

          {/* <View style={styles.arrivalCard}>
            <View style={styles.iconBox}>
              <View style={styles.miniRider} />
            </View>
            <View>
              <AppText color="#888" size={10} weight="medium">
                ESTIMATED TIME
              </AppText>
              <AppText color="#FFF" size={16} weight="bold">
                30 Minutes
              </AppText>
            </View>
          </View> */}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroContainer: {
    width: "100%",
    height: height * 0.14,
    justifyContent: "center",
    alignItems: "center",
  },
  phoneBody: {
    width: width * 0.9,
    height: "100%",
    backgroundColor: "#000",

    borderWidth: 8,
    borderColor: "#000",
    overflow: "hidden",
  },
  mapCanvas: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000",
  },

  gridLineV: {
    position: "absolute",
    width: 1,
    height: "100%",
    backgroundColor: "#ffffff12",
  },
  gridLineH: {
    position: "absolute",
    height: 1,
    width: "100%",
    backgroundColor: "#ffffff12",
  },

  riderMarker: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  riderCore: {
    width: 32,
    height: 32,
    backgroundColor: "#ff0000",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  riderHelm: {
    width: 10,
    height: 10,
    backgroundColor: "#FFF",
    borderRadius: 5,
    marginBottom: 2,
  },
  riderBody: {
    width: 16,
    height: 6,
    backgroundColor: "#FFF",
    borderRadius: 3,
  },
  riderShadow: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(247, 117, 34, 0.2)",
  },

  destinationNode: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#ff0000",
    borderWidth: 2,
    borderColor: "#FFF",
  },
  pingCircle: {
    position: "absolute",
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(247, 117, 34, 0.3)",
    left: -11,
    top: -11,
  },

  phoneGlass: {
    ...StyleSheet.absoluteFill,
    padding: 12,
  },
  notch: {
    width: 80,
    height: 25,
    backgroundColor: "#121212",
    alignSelf: "center",
    marginTop: -22,
    borderRadius: 12,
  },
  topBar: { alignItems: "center", marginTop: 5 },
  arrivalCard: {
    position: "absolute",
    bottom: 20,
    left: 30,
    right: 30,
    backgroundColor: "#262626",
    borderRadius: 24,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(247, 117, 34, 0.15)",
    marginRight: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  miniRider: {
    width: 15,
    height: 15,
    backgroundColor: "#ff0000",
    borderRadius: 4,
  },

  textSection: { marginTop: 0 },
  headerText: { letterSpacing: -1.5 },
  subText: { marginTop: 16 },
  footer: { marginTop: 20 },
  loginLink: { marginTop: 25, alignItems: "center" },
});

export default AnimationRiderMap;
