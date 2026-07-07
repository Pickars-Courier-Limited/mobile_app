import { useTheme } from "@/contexts/ThemeContext";
import React from "react";
import { TextInput, TextInputProps, StyleSheet } from "react-native";

export const AppInput: React.FC<TextInputProps> = (props) => {
  const { theme, isDark } = useTheme();

  return (
    <TextInput
      style={[
        styles.input,
        {
          backgroundColor: isDark ? "#ffffff12" : "transparent",
          color: theme.text,
          borderColor: theme.gray + 80,
          padding: 16,
          borderWidth: isDark ? 0 : 0.5,
        },
      ]}
      placeholderTextColor={theme.inputPlaceholder}
      {...props}
    />
  );
};

const styles = StyleSheet.create({
  input: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 48,
    fontSize: 16,
    fontFamily: "Lufga-Regular",
  },
});
