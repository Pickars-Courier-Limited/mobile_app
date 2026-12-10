import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import React from "react";
import {
  TextInput,
  TextInputProps,
  View,
  StyleSheet,
  Platform,
} from "react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";

interface AppTextInputProps extends TextInputProps {
  label?: string;
  error?: string;
  containerStyle?: object;
  inputStyle?: object;
}

const fontMap = Platform.select({
  ios: {
    regular: "Lufga-Regular",
  },
  android: {
    regular: "Lufga-Regular",
  },
  default: {
    regular: "Lufga-Regular",
  },
});

export const AppTextInput: React.FC<AppTextInputProps> = ({
  label,
  error,
  placeholder,
  containerStyle,
  inputStyle,
  ...rest
}) => {
  const { theme, isDark } = useTheme();
  const colors = {
    bg: isDark ? "#000000" : "#FFFFFF",
    border: isDark ? theme.inputBorder : "rgba(0,0,0,0.07)",
    text: isDark ? "#FFFFFF" : "#111111",
    muted: isDark ? "#8E8E93" : "#666666",
    error: isDark ? "#FC0404" : "#FF0000",
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <AppText size={14} weight="medium" color={tc(colors.text)}>
          {label}
        </AppText>
      )}

      <TextInput
        style={[[{ fontFamily: "Lufga-Regular" }, [
          styles.input,
          {
            backgroundColor: tbg("transparent"),
            borderColor: error ? tbd(colors.error) : isDark ? colors.border : tbd(colors.border),
            color: tc(colors.text, "text"),
            fontFamily: fontMap.regular,
            marginTop: 8,
            borderRadius: 300,
          },
          inputStyle,
        ]], { letterSpacing: 0 }]}
        placeholder={placeholder}
        placeholderTextColor={tc(colors.muted + 75)}
        keyboardAppearance={isDark ? "dark" : "light"}
        {...rest}
      />

      {error && (
        <AppText size={12} color={tc(colors.error)} style={styles.errorText}>
          {error}
        </AppText>
      )}
    </View>
  );
};

const styles = themedSheet({
  container: {
    marginBottom: 16,
  },
  label: {
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  input: {
    height: 54,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    fontSize: 14,
  },
  errorText: {
    marginTop: 6,
    paddingHorizontal: 4,
  },
});
