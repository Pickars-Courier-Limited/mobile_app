import { tc } from "@/theme/themedSheet";
import React from "react";
import { Text, TextProps } from "react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { normalize } from "@/theme/palette";

export type FontWeight =
  | "regular"
  | "medium"
  | "bold"
  | "extraBold"
  | "semibold"
  | "light"
  | "black";

interface AppTextProps extends TextProps {
  children: React.ReactNode;
  size?: number;
  color?: string;
  weight?: FontWeight;
  opacity?: number;
}

const fontMap = {
  regular: "Lufga-Regular",
  medium: "Lufga-Medium",
  semibold: "Lufga-SemiBold",
  bold: "Lufga-Bold",
  extraBold: "Lufga-ExtraBold",
  light: "Lufga-Light",
  black: "Lufga-Black",
};

export const AppText: React.FC<AppTextProps> = ({
  children,
  size = 14,
  color,
  weight = "regular",
  opacity = 1,
  style,
  ...rest
}) => {
  const { theme, isDark } = useTheme();
  // Any colour passed in is snapped onto the palette for the active mode
  // (ink → #111111 / #FFFFFF, greys → muted tokens, red → #FF0000 / #FC0404).
  const resolved = color == null ? theme.text : (normalize("color", color, "", isDark) as string);
  return (
  <Text
    style={[
      {
        fontFamily: fontMap[weight] || fontMap.regular,
        fontSize: size,
        color: tc(resolved, "resolved"),
        opacity,
      },
      style,
    ]}
    {...rest}
  >
    {children}
  </Text>
);
};
