import React, { createContext, useContext, useState } from "react";

const Colors = {
  primary: "#FF0000",
  white: "#FFFFFF",
  black: "#000",
  gray: "#666666",
  lightGray: "#D3D3D3",
  inputLight: "#F0F0F0",
  inputDark: "#1C1C1E",
  newBg: "#FFF4F4",
};

const lightTheme = {
  background: Colors.white,
  text: Colors.black,
  primary: Colors.primary,
  gray: Colors.gray,
  lightGray: Colors.lightGray,
  inputBackground: Colors.inputLight,
  inputPlaceholder: Colors.gray,
  newBg: '#f4f4f4',
};

const darkTheme = {
  background: Colors.black,
  text: Colors.white,
  primary: Colors.primary,
  gray: Colors.gray,
  lightGray: Colors.lightGray,
  inputBackground: Colors.inputDark,
  inputPlaceholder: Colors.lightGray,
  newBg: '#020202',
};

interface ThemeContextType {
  theme: typeof lightTheme;
  isDark: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: lightTheme,
  isDark: false,
  toggleTheme: () => {},
});

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  // Explicitly setting the default state to false ensures light mode on mount
  const [isDark, setIsDark] = useState<boolean>(false);

  const toggleTheme = () => setIsDark((prev) => !prev);
  
  // Logic to switch theme object based on state
  const theme = isDark ? darkTheme : lightTheme;

  return (
    <ThemeContext.Provider value={{ theme, isDark, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);