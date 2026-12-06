import { isActiveDark } from "@/theme/themedSheet";
import { useTheme } from "@/contexts/ThemeContext";
import { themedSheet, tc, tbg, tbd } from "@/theme/themedSheet";
import { useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  useWindowDimensions,
  TouchableOpacity,
  Animated,
  Easing,
  Platform,
} from "react-native";
import { AppText } from "@/components/texts/AppText";

interface ToastProps {
  message: string;
  type: "success" | "error";
  title?: string;
  description?: string;
}

const Toast: React.FC<ToastProps> = ({ message, type, title, description }) => {
  useTheme(); // re-render when the theme changes
  const { width } = useWindowDimensions();
  const slideAnim = useRef(new Animated.Value(-200)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const progressWidth = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Entrance Animation
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: Platform.OS === "ios" ? 60 : 40,
        useNativeDriver: true,
        friction: 9,
        tension: 50,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }),
    ]).start();

    // Progress Bar (Draining effect)
    Animated.timing(progressWidth, {
      toValue: 1,
      duration: 3800,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();

    const timer = setTimeout(() => dismissToast(), 4000);
    return () => clearTimeout(timer);
  }, []);

  const dismissToast = () => {
    Animated.timing(slideAnim, {
      toValue: -200,
      duration: 350,
      easing: Easing.in(Easing.poly(2)),
      useNativeDriver: true,
    }).start();
  };

  const accentColor = type === "success" ? "#16A34A" : isActiveDark() ? "#FC0404" : "#FF0000";

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          width: width - 40,
          opacity: opacityAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.container}>
        <View style={styles.contentRow}>
          <View style={styles.textColumn}>
            {/* All text now forced to #FFFFFF */}
            <AppText size={16} color={tc("#FFFFFF")} weight="bold">
              {title || (type === "success" ? "Success" : "Error")}
            </AppText>

            <AppText size={14} color={tc("#FFFFFF")} style={styles.messageText}>
              {message}
            </AppText>

            {description && (
              <AppText
                size={12}
                color={tc("#FFFFFF")}
                style={[styles.descText, { opacity: 0.8 }]}
              >
                {description}
              </AppText>
            )}

            {/* Progress Bar - Still uses accentColor for status differentiation */}
            <View style={styles.progressWrapper}>
              <View style={styles.track} />
              <Animated.View
                style={[
                  styles.bar,
                  {
                    backgroundColor: tbg(accentColor),
                    width: progressWidth.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["100%", "0%"],
                    }),
                  },
                ]}
              />
            </View>
          </View>

          <TouchableOpacity onPress={dismissToast} style={styles.closeArea}>
            <AppText color={tc("#FFFFFF")} style={{ opacity: 0.5 }} size={16}>
              ✕
            </AppText>
          </TouchableOpacity>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = themedSheet({
  wrapper: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 99999,
  },
  container: {
    backgroundColor: "#17140F",
    borderRadius: 16,
    padding: 18, // Slightly more padding for a better feel
    borderWidth: 1,
    borderColor: "#333",

  },
  contentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  textColumn: {
    flex: 1,
  },
  messageText: {
    marginTop: 4,
    lineHeight: 20,
  },
  descText: {
    marginTop: 4,
  },
  closeArea: {
    padding: 4,
    marginLeft: 12,
  },
  progressWrapper: {
    height: 3,
    width: "100%",
    marginTop: 14,
    borderRadius: 2,
    overflow: "hidden",
  },
  track: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#FFFFFF15",
  },
  bar: {
    height: "100%",
  },
});

export default Toast;
