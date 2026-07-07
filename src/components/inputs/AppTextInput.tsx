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
    regular: "LufgaRegular",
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
    bg: isDark ? "#1B1B1F" : "#F5F5F7",
    border: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)",
    text: isDark ? "#FFFFFF" : "#111111",
    muted: isDark ? "#8B8B93" : "#666666",
    error: "#FF3B30",
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <AppText size={14} weight="medium" color={colors.textPrimary}>
          {label}
        </AppText>
      )}

      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: "transparent˝",
            borderColor: error ? colors.error : colors.border,
            color: colors.text,
            fontFamily: fontMap.regular,
            marginTop: 8,
            borderRadius: 300,
          },
          inputStyle,
        ]}
        placeholder={placeholder}
        placeholderTextColor={colors.muted + 75}
        {...rest}
      />

      {error && (
        <AppText size={12} color={colors.error} style={styles.errorText}>
          {error}
        </AppText>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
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
