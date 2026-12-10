import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { themedSheet } from "@/theme/themedSheet";
import React, {
  createContext,
  useState,
  useEffect,
  useContext,
  ReactNode,
} from "react";
import {
  View,
  Modal,
  StyleSheet,
  Pressable,
  Linking,
  Platform,
  ScrollView,
} from "react-native";
import * as Location from "expo-location";
import { reverseGeocode } from "@/services/maps/mapsApi";

import { AppText } from "@/components/texts/AppText"; // Assuming you have this
import { RoundedButton } from "@/components/buttons/RoundedButton"; // Optional, or use Pressable

interface LocationContextProps {
  currentLocation: {
    placeName: string | null;
    latitude: number;
    longitude: number;
  } | null;
  region: {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  } | null;
  isLoading: boolean;
  error: string | null;
}

const LocationContext = createContext<LocationContextProps | undefined>(
  undefined
);

interface LocationProviderProps {
  children: ReactNode;
}

export const LocationProvider: React.FC<LocationProviderProps> = ({
  children,
}) => {
  const [currentLocation, setCurrentLocation] =
    useState<LocationContextProps["currentLocation"]>(null);
  const [region, setRegion] = useState<LocationContextProps["region"] | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [showPermissionModal, setShowPermissionModal] = useState(false);

  const requestLocationPermission = async (): Promise<boolean> => {
    const { status } = await Location.requestForegroundPermissionsAsync();

    if (status !== "granted") {
      setShowPermissionModal(true); // Show bottom modal instead of Alert
      return false;
    }
    return true;
  };

  const fetchCurrentLocation = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const { latitude, longitude } = coords;

      setRegion({
        latitude,
        longitude,
        latitudeDelta: 0.0922,
        longitudeDelta: 0.0421,
      });

      try {
        // Through the Pickars server (it holds the Google key).
        const placeName = (await reverseGeocode(latitude, longitude)) ?? "Unknown location";

        setCurrentLocation({ placeName, latitude, longitude });
      } catch {
        setCurrentLocation({
          placeName: "Unknown location",
          latitude,
          longitude,
        });
      }
    } catch (locError) {
      setError("Unable to retrieve location.");
      console.error("Location error:", locError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenSettings = () => {
    setShowPermissionModal(false);
    Linking.openSettings();
  };

  const handleCancel = () => {
    setShowPermissionModal(false);
  };

  useEffect(() => {
    (async () => {
      const hasPermission = await requestLocationPermission();
      if (hasPermission) {
        await fetchCurrentLocation();
      } else {
        setIsLoading(false);
      }
    })();
  }, []);

  return (
    <LocationContext.Provider
      value={{ currentLocation, region, isLoading, error }}
    >
      {children}

      {/* Bottom Permission Modal */}
      <Modal
        visible={showPermissionModal}
        transparent
        animationType="slide"
        onRequestClose={handleCancel}
      >
        <View style={styles.modalOverlay}>
          <BlurBackdrop onPress={handleCancel} />
          <View style={styles.bottomModal}>
            <ScrollView style={styles.modalBody} bounces={false} showsVerticalScrollIndicator={false}>
            <AppText weight="bold" size={20} style={styles.modalTitle}>
              Location Permission Required
            </AppText>

            <AppText style={styles.modalMessage}>
              Location permission is required to use this feature. Please grant
              location access to continue.
            </AppText>
            </ScrollView>

            <View style={styles.buttonContainer}>
              <Pressable style={styles.cancelButton} onPress={handleCancel}>
                <AppText style={styles.cancelText}>Cancel</AppText>
              </Pressable>

              <RoundedButton
                title="Open Settings"
                onPress={handleOpenSettings}
                style={styles.settingsButton}
              />
            </View>
          </View>
        </View>
      </Modal>
    </LocationContext.Provider>
  );
};

export const useLocation = (): LocationContextProps => {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error("useLocation must be used within a LocationProvider");
  }
  return context;
};

const styles = themedSheet({
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  bottomModal: {
    maxHeight: "85%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: Platform.OS === "ios" ? 40 : 24,
  },
  modalBody: { flexGrow: 0, flexShrink: 1 },
  modalTitle: {
    textAlign: "center",
    marginBottom: 12,
    color: "#1f2937",
  },
  modalMessage: {
    textAlign: "center",
    color: "#4b5563",
    lineHeight: 22,
    marginBottom: 32,
  },
  buttonContainer: {
    gap: 12,
  },
  cancelButton: {
    paddingVertical: 16,
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: "#f3f4f6",
  },
  cancelText: {
    color: "#4b5563",
    fontWeight: "600",
  },
  settingsButton: {
    // You can override RoundedButton styles if needed
  },
});
