import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { Platform, View, StyleSheet, Linking, Alert } from "react-native";

import axios from "axios";
import NetInfo from "@react-native-community/netinfo";

// Contexts
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { LocationProvider } from "@/contexts/LocationContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { SocketProvider } from "@/contexts/SocketContext";

// Redux
import { Provider } from "react-redux";
import store from "@/api/store";

// Components
import { AppText } from "@/components/texts/AppText";
import { RoundedButton } from "@/components/buttons/RoundedButton";
import { AppUpdateModal } from "@/components/modals/AppUpdateModal"; // ← New Import

import { BaseUrl } from "@/api/baseurl";

SplashScreen.preventAutoHideAsync();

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

  // App Update
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateData, setUpdateData] = useState<any>(null);

  // Network Listener
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const connected = !!state.isConnected && !!state.isInternetReachable;
      setIsConnected(connected);
      setShowNoInternetModal(!connected);
    });

    NetInfo.fetch().then((state) => {
      const connected = !!state.isConnected && !!state.isInternetReachable;
      setIsConnected(connected);
      setShowNoInternetModal(!connected);
    });

    return () => unsubscribe();
  }, []);

  // App Update Check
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
        const currentAppVersion = "1.0.0"; // ← Update this with your current version

        if (data.updateAvailable && data.currentVersion !== currentAppVersion) {
          setUpdateData(data);
          setShowUpdateModal(true);
        }
      }
    } catch (error: any) {
      console.log("App update check failed:", error.message);
    }
  };

  // Opens the correct App Store / Play Store link (per the platform the
  // backend already resolved into updateData.updateUrl) and falls back to
  // an alert if the device can't handle the URL for some reason.
  const openStoreLink = async (url?: string) => {
    if (!url) {
      console.log("No store URL provided");
      return;
    }

    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert(
          "Unable to open store",
          "We couldn't open the app store link on this device."
        );
      }
    } catch (error) {
      console.log("Failed to open store link:", error);
      Alert.alert(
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
      const connected = !!state.isConnected && !!state.isInternetReachable;
      if (connected) setShowNoInternetModal(false);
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
            <AuthProvider>
              <Provider store={store}>
                <Stack
                  screenOptions={{
                    headerShown: false,
                    animation: "slide_from_right",
                  }}
                />

                {/* No Internet Modal */}
                {showNoInternetModal && (
                  <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                      <AppText
                        weight="bold"
                        size={22}
                        style={{ marginBottom: 12, textAlign: "center" }}
                      >
                        No Internet Connection
                      </AppText>
                      <AppText
                        style={{
                          textAlign: "center",
                          marginBottom: 32,
                          lineHeight: 22,
                        }}
                      >
                        Please check your internet connection and try again.
                      </AppText>
                      <RoundedButton
                        title={isRetrying ? "Checking..." : "Retry"}
                        onPress={handleRetry}
                        disabled={isRetrying}
                      />
                    </View>
                  </View>
                )}

                {/* Standalone App Update Modal */}
                <AppUpdateModal
                  visible={showUpdateModal}
                  updateData={updateData}
                  onUpdate={() => openStoreLink(updateData?.updateUrl)}
                  onLater={() => setShowUpdateModal(false)}
                />
              </Provider>
            </AuthProvider>
          </SocketProvider>
        </ToastProvider>
      </LocationProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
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
});
