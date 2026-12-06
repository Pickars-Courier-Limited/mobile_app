import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import { useEffect } from "react";
import {
  TouchableOpacity,
  TouchableOpacityProps,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  cancelAnimation,
} from "react-native-reanimated";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";

interface RoundedButtonProps extends TouchableOpacityProps {
  title: string;
  onPress: () => void;
  size?: number;
  variant?: "primary" | "outline";
  isLoading?: boolean; // New prop
  style?: any;
  disabled?: boolean;
}

export const RoundedButton: React.FC<RoundedButtonProps> = ({
  title,
  onPress,
  size = 16,
  variant = "primary",
  isLoading = false,
  style,
  disabled,
  ...rest
}) => {
  const { theme } = useTheme();
  const isOutline = variant === "outline";

  // Animation value for rotation
  const rotation = useSharedValue(0);

  // Setup spinning animation
  useEffect(() => {
    if (isLoading) {
      rotation.value = withRepeat(
        withTiming(360, { duration: 1000, easing: Easing.linear }),
        -1 // Infinite repeat
      );
    } else {
      cancelAnimation(rotation);
      rotation.value = 0;
    }
  }, [isLoading]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          backgroundColor: tbg(isOutline ? "transparent" : theme.primary, "theme.primary"),
          borderWidth: isOutline ? 2 : 0,
          borderColor: tbd(isOutline ? theme.primary : "transparent"),
        },
        (disabled || isLoading) && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={disabled || isLoading}
      {...rest}
    >
      {isLoading ? (
        <Animated.View style={animatedStyle}>
          <ActivityIndicator color={tc(isOutline ? theme.primary : "#FFFFFF")} />
        </Animated.View>
      ) : (
        <AppText
          weight="bold"
          size={size}
          color={tc(isOutline ? theme.primary : "#FFFFFF")}
          style={styles.text}
        >
          {title}
        </AppText>
      )}
    </TouchableOpacity>
  );
};

const styles = themedSheet({
  button: {
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  text: {
    textAlign: "center",
  },
  disabled: {
    opacity: 0.6,
  },
});
