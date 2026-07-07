import React from "react";
import { Text, TextProps } from "react-native";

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
  color = "#000",
  weight = "regular",
  opacity = 1,
  style,
  ...rest
}) => (
  <Text
    style={[
      {
        fontFamily: fontMap[weight] || fontMap.regular,
        fontSize: size,
        color,
        opacity,
      },
      style,
    ]}
    {...rest}
  >
    {children}
  </Text>
);
