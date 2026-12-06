import { themedSheet, tc } from "@/theme/themedSheet";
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
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { RoundedButton } from "@/components/buttons/RoundedButton";


const { width, height } = Dimensions.get("window");

const OnboardingScreen = () => {
  const router = useRouter();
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
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: theme.background, paddingTop: 24 },
      ]}
    >
      <StatusBar style={isDark ? "light" : "dark"} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Theme Toggle */}
        <View style={styles.header}>
          {/* <Pressable onPress={toggleTheme} style={styles.themeToggle}>
            <AppText weight="bold" color={theme.primary} size={17}>
              Pickars
            </AppText>
          </Pressable> */}
        </View>

        <View style={styles.heroContainer}>
          <View style={styles.phoneBody}>
            {/* Map Background */}
            <View style={styles.mapCanvas}>
              {[...Array(12)].map((_, i) => (
                <View
                  key={`v-${i}`}
                  style={[styles.gridLineV, { left: i * 40 }]}
                />
              ))}
              {[...Array(10)].map((_, i) => (
                <View
                  key={`h-${i}`}
                  style={[styles.gridLineH, { top: i * 40 }]}
                />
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
              <View style={styles.notch} />
              <View style={styles.topBar}>
                <AppText
                  color={tc("rgba(255,255,255,0.4)")}
                  size={10}
                  style={{ letterSpacing: 2 }}
                >
                  LIVE TRACKING
                </AppText>
              </View>

              <View style={styles.arrivalCard}>
                <View style={styles.iconBox}>
                  <View style={styles.miniRider} />
                </View>
                <View>
                  <AppText color={tc("#888")} size={10}>
                    ESTIMATED TIME
                  </AppText>
                  <AppText color={tc("#FFF")} size={16} weight="semibold">
                    4 Minutes
                  </AppText>
                </View>
              </View>
            </View>
          </View>
        </View>

        <Animated.View style={[styles.textSection, { opacity: contentFade }]}>
          <AppText
            weight="bold"
            size={36}
            color={theme.text}
            style={styles.headerText}
          >
            Just Send it.{"\n"}We{" "}
            <AppText weight="bold" size={36} color={theme.primary}>
              Got It.
            </AppText>
          </AppText>

          <AppText
            size={15}
            color={tc("#666")}
            style={styles.subText}
            weight="regular"
          >
            Professional dispatch riders at your fingertips. Relax while we
            handle the hustle.
          </AppText>
        </Animated.View>

        <View style={styles.footer}>
          <RoundedButton
            title="Get Started"
            onPress={() => router.push("/(auth)/signup")}
          />

          <Pressable
            onPress={() => router.push("/(auth)/login")}
            style={styles.loginLink}
          >
            <AppText size={15} color={tc("#666")}>
              Already have an account?{" "}
              <AppText weight="bold" color={theme.primary}>
                Sign In
              </AppText>
            </AppText>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = themedSheet({
  container: { flex: 1 },
  header: {
    position: "absolute",
    top: 20,
    right: 24,
    zIndex: 20,
  },
  themeToggle: {
    padding: 10,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.08)",
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 40,
  },

  heroContainer: {
    width: "100%",
    height: height * 0.44,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 40,
  },
  phoneBody: {
    width: width * 0.9,
    height: "100%",
    backgroundColor: "#121212",
    borderRadius: 40,
    borderWidth: 8,
    borderColor: "#121212",
    overflow: "hidden",

  },
  mapCanvas: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#1A1A1A",
  },

  gridLineV: {
    position: "absolute",
    width: 1,
    height: "100%",
    backgroundColor: "#262626",
  },
  gridLineH: {
    position: "absolute",
    height: 1,
    width: "100%",
    backgroundColor: "#262626",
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
    left: 12,
    right: 12,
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

export default OnboardingScreen;
