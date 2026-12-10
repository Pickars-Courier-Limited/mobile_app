import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Appearance, Platform, useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SystemUI from "expo-system-ui";
import { lightTheme, darkTheme, type AppTheme } from "@/theme/palette";
import { setActiveDark } from "@/theme/themedSheet";

export type ThemeMode = "system" | "light" | "dark";
const STORAGE_KEY = "pickars.themeMode";

interface ThemeContextType {
  theme: AppTheme;
  isDark: boolean;
  /** What the user picked in Settings. */
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  /** Kept for older callers: flips between light and dark. */
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: lightTheme,
  isDark: false,
  mode: "system",
  setMode: () => {},
  toggleTheme: () => {},
});

// Capture the true OS scheme once at startup before Appearance.setColorScheme overrides it
const INITIAL_OS_SCHEME =
  Appearance.getColorScheme() === "dark" ? "dark" : "light";

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [ready, setReady] = useState(false);
  const live = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (v === "light" || v === "dark" || v === "system") {
          setModeState(v);
        }
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const isDark =
    mode === "system"
      ? (live ?? INITIAL_OS_SCHEME) === "dark"
      : mode === "dark";

  // Update synchronously before paint so themedSheet reads the latest variant
  setActiveDark(isDark);
  useLayoutEffect(() => {
    setActiveDark(isDark);
  }, [isDark]);

  const theme = isDark ? darkTheme : lightTheme;

  useEffect(() => {
    try {
      // Reset to the system scheme. Android's native module rejects null (it
      // crashes with "Parameter specified as non-null is null") and takes
      // "unspecified"; iOS keeps null, unchanged.
      const systemValue = Platform.OS === "android" ? "unspecified" : null;
      (Appearance as any).setColorScheme?.(mode === "system" ? systemValue : mode);
    } catch {
      /* ignore on unsupported RN versions */
    }
    SystemUI.setBackgroundColorAsync(theme.background).catch(() => undefined);
  }, [mode, theme.background]);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    AsyncStorage.setItem(STORAGE_KEY, m).catch(() => undefined);
  }, []);

  const toggleTheme = useCallback(() => {
    setMode(isDark ? "light" : "dark");
  }, [isDark, setMode]);

  const value = useMemo(
    () => ({ theme, isDark, mode, setMode, toggleTheme }),
    [theme, isDark, mode, setMode, toggleTheme],
  );

  if (!ready) return null;

  return (
    <ThemeContext.Provider value={value}>
      {/* Keying by isDark forces screens using static themedSheet styles to re-evaluate immediately */}
      <React.Fragment key={isDark ? "dark" : "light"}>
        {children}
      </React.Fragment>
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
