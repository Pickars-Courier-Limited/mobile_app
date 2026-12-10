import "@/utils/secureLogging"; // first: release builds never log tokens/OTPs/phones
import { openExternal } from "@/services/security/safeParams";
// Must run first: lets push notifications show while the app is open.
import "@/services/push/notificationHandler";
import { themedSheet } from "@/theme/themedSheet";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { Platform, View, StyleSheet, Linking, Modal } from "react-native";
import Constants from "expo-constants";
import { useOtaUpdates } from "@/services/updates/useOtaUpdates";
import { compareVersions } from "@/utils/semver";

import axios from "axios";
import NetInfo from "@react-native-community/netinfo";

// Contexts
import { ThemeProvider, useTheme } from "@/contexts/ThemeContext";
import { AppOpenTracker } from "@/components/app/AppOpenTracker";
import { ShakeToReport } from "@/components/app/ShakeToReport";
import { AppAlertHost, showAlert } from "@/components/modals/AppAlert";
import { WalletSync } from "@/components/app/WalletSync";
import { AndroidCallReadiness } from "@/components/app/AndroidCallReadiness";
import { LiveActivityBridge } from "@/components/app/LiveActivityBridge";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { ToastProvider } from "@/contexts/ToastContext";
import { LocationProvider } from "@/contexts/LocationContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { CustomerCallProvider } from "@/contexts/CustomerCallProvider";
import { SocketProvider } from "@/contexts/SocketContext";

// Redux
import { Provider } from "react-redux";
import store from "@/store";

// Components
import { AppText } from "@/components/texts/AppText";
import { RoundedButton } from "@/components/buttons/RoundedButton";
import { AppUpdateModal } from "@/components/modals/AppUpdateModal";

import { BaseUrl } from "@/config/env";
import NoInternetModal from "@/components/modals/NoInternetModal";
import { registerDeviceAnonymously } from "@/services/push/pushNotifications";
import { NotificationDeepLinkBridge } from "@/components/notifications/NotificationDeepLinkBridge";

SplashScreen.preventAutoHideAsync();

type BottomAlertState = {
  visible: boolean;
  title: string;
  message: string;
};

/** Screen background + status bar follow the active theme. */
function ThemedStack() {
  const { theme, isDark } = useTheme();
  return (
    <>
      <ExpoStatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          contentStyle: { backgroundColor: theme.background },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    "Lufga-Black": require("../../assets/fonts/LufgaBlack.ttf"),
    "Lufga-Bold": require("../../assets/fonts/LufgaBold.ttf"),
    "Lufga-Medium": require("../../assets/fonts/LufgaMedium.ttf"),
    "Lufga-Regular": require("../../assets/fonts/LufgaRegular.ttf"),
    "Lufga-SemiBold": require("../../assets/fonts/LufgaSemiBold.ttf"),
    "Lufga-Light": require("../../assets/fonts/LufgaLight.ttf"),
  });

  const [showNoInternetModal, setShowNoInternetModal] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean | null>(true);

  // Track whether initial network check has completed to stop false triggers on load
  const [hasCheckedNetwork, setHasCheckedNetwork] = useState(false);

  // App Update
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateData, setUpdateData] = useState<any>(null);

  // Bottom-sheet alert (replaces native Alert.alert)
  const [bottomAlert, setBottomAlert] = useState<BottomAlertState>({
    visible: false,
    title: "",
    message: "",
  });

  const showBottomAlert = (title: string, message: string) => showAlert(title, message);

  const closeBottomAlert = () => {
    setBottomAlert((prev) => ({ ...prev, visible: false }));
  };

  // Register this device for (promotional) push notifications on first launch,
  // before login. Linking to the user happens in AuthContext after login.
  useEffect(() => {
    registerDeviceAnonymously();
  }, []);

  // Tapping a push: chat → open chat; missed call → open the ride.

  // Over-the-air updates (EAS Update) — see services/updates/useOtaUpdates.ts
  useOtaUpdates();

  // Network Listener
  useEffect(() => {
    const handleNetworkState = (state: any) => {
      // NetInfo sometimes returns null/undefined for reachability on initial boot
      if (state.isConnected !== null) {
        const connected =
          !!state.isConnected && (state.isInternetReachable ?? true);
        setIsConnected(connected);

        // Only display modal if we've completed the check AND we are offline
        if (hasCheckedNetwork) {
          setShowNoInternetModal(!connected);
        }
      }
    };

    const unsubscribe = NetInfo.addEventListener(handleNetworkState);

    NetInfo.fetch().then((state) => {
      const connected =
        !!state.isConnected && (state.isInternetReachable ?? true);
      setIsConnected(connected);
      setHasCheckedNetwork(true); // Mark initial check as done

      if (!connected) {
        setShowNoInternetModal(true);
      }
    });

    return () => unsubscribe();
  }, [hasCheckedNetwork]);

  // App Update Check (Backend version check)
  const checkAppUpdate = async () => {
    try {
      const platform = Platform.OS;
      const response = await axios.get(
        `${BaseUrl}/api/v1/app-updates/version`,
        {
          params: { platform },
          timeout: 8000,
        }
      );

      if (response.data.success) {
        const data = response.data;
        // This build's version (app.json "version", e.g. 32.0.0).
        const currentAppVersion = Constants.expoConfig?.version ?? "0.0.0";
        // Store has a newer build → prompt; below the minimum → forced update.
        const newerInStore = data.updateAvailable !== false && compareVersions(data.currentVersion, currentAppVersion) > 0;
        const belowMinimum = compareVersions(currentAppVersion, data.minRequiredVersion) < 0;

        if (newerInStore || belowMinimum) {
          setUpdateData({ ...data, forceUpdate: belowMinimum || (data.forceUpdate === true && newerInStore) });
          setShowUpdateModal(true);
        }
      }
    } catch (error: any) {
      console.log("App update check failed:", error.message);
    }
  };

  const openStoreLink = async (url?: string) => {
    if (!url) {
      console.log("No store URL provided");
      return;
    }

    try {
      // Store URL comes from the server: only open trusted store/web hosts.
      const opened = await openExternal(url);
      if (!opened) {
        showBottomAlert(
          "Unable to open store",
          "We couldn't open the app store link on this device."
        );
      }
    } catch (error) {
      console.log("Failed to open store link:", error);
      showBottomAlert(
        "Unable to open store",
        "Something went wrong trying to open the store link."
      );
    }
  };

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
      checkAppUpdate();
    }
  }, [fontsLoaded]);

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      const state = await NetInfo.fetch();
      const connected =
        !!state.isConnected && (state.isInternetReachable ?? true);
      setIsConnected(connected);
      if (connected) {
        setShowNoInternetModal(false);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsRetrying(false);
    }
  };

  if (!fontsLoaded) return null;

  return (
    <ThemeProvider>
      <LocationProvider>
        <ToastProvider>
          <SocketProvider>
            <Provider store={store}>
              <AuthProvider>
                <CustomerCallProvider>
                <NotificationDeepLinkBridge />
                <ThemedStack />
                <AppOpenTracker />
                <ShakeToReport />
                <WalletSync />
                {/* iOS Live Activities: draft reminder + live delivery card. */}
                {Platform.OS === "ios" && <LiveActivityBridge />}
                {Platform.OS === "android" && <AndroidCallReadiness />}

                <NoInternetModal
                  visible={showNoInternetModal}
                  isRetrying={isRetrying}
                  onRetry={handleRetry}
                  onClose={() => setShowNoInternetModal(false)}
                />
                {/* Standalone App Update Modal */}
                <AppUpdateModal
                  visible={showUpdateModal}
                  updateData={updateData}
                  onUpdate={() => openStoreLink(updateData?.updateUrl)}
                  onLater={() => setShowUpdateModal(false)}
                />

                {/* Themed bottom-sheet alerts (replaces Alert.alert app-wide) */}
                <AppAlertHost />
                </CustomerCallProvider>
              </AuthProvider>
            </Provider>
          </SocketProvider>
        </ToastProvider>
      </LocationProvider>
    </ThemeProvider>
  );
}

const styles = themedSheet({
  modalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "flex-end",
    zIndex: 9999,
  },
  modalContent: {
    backgroundColor: "#fff",
    padding: 28,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 48,
  },
  alertTitle: {
    fontFamily: "Lufga-SemiBold",
    fontSize: 18,
    marginBottom: 8,
  },
  alertMessage: {
    fontFamily: "Lufga-Regular",
    fontSize: 14,
    marginBottom: 20,
    color: "#555",
  },
});
