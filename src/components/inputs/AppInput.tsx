import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import { useTheme } from "@/contexts/ThemeContext";
import { TextInput, TextInputProps, StyleSheet } from "react-native";

export const AppInput: React.FC<TextInputProps> = (props: any) => {
  const { theme, isDark } = useTheme();

  return (
    <TextInput
      style={[[{ fontFamily: "Lufga-Regular" }, [
        styles.input,
        {
          backgroundColor: tbg(isDark ? "#121212" : "transparent", "transparent"),
          color: theme.text,
          borderColor: isDark ? theme.inputBorder : theme.gray + 80,
          padding: 16,
          borderWidth: isDark ? 1 : 0.5,
        },
      ]], { letterSpacing: 0 }]}
      placeholderTextColor={theme.inputPlaceholder}
      keyboardAppearance={isDark ? "dark" : "light"}
      {...props}
    />
  );
};

const styles = themedSheet({
  input: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 48,
    fontSize: 16,
    fontFamily: "Lufga-Regular",
  },
});
