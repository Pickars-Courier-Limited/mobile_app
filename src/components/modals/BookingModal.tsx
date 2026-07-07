import { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Platform,
  Dimensions,
  ActivityIndicator,
  Animated,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Keyboard,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router"; // 1. Added routing import
import { AppText } from "@/components/texts/AppText";
import { GooglePlacesAutocomplete } from "@/helpers/CustomGoogleAutoComplete";
import { useTheme } from "@/contexts/ThemeContext";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

export const PRIMARY = "#FF0000";
const RADIUS = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 };

export type BrandColors = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  accentDim: string;
};

export type PlacePrediction = {
  place_id: string;
  description: string;
  latitude?: number; // 2. Added spatial geometry typing placeholders
  longitude?: number;
};

export type BookingFor = "self" | "other";

export type BookingDetails = {
  pickup: PlacePrediction;
  bookingFor: BookingFor;
  fullName?: string;
  phoneNumber?: string;
};

type BookingModalProps = {
  visible: boolean;
  colors: BrandColors;
  isDark: boolean;
  onClose: () => void;
  onConfirm: (details: BookingDetails) => void;
};

const GOOGLE_PLACES_API_KEY = "AIzaSyDEA03t46Rxy4uqPY7hcQmqyfU7uPpkh2c";

async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<PlacePrediction | null> {
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_PLACES_API_KEY}`
    );
    const json = await res.json();
    if (json.results && json.results.length > 0) {
      const result = json.results[0];
      return {
        place_id: result.place_id,
        description: result.formatted_address,
        latitude: lat,
        longitude: lng,
      };
    }
    return null;
  } catch (e) {
    console.log("[Pickars] Reverse geocode error:", e);
    return null;
  }
}

export function BookingModal({
  visible,
  colors,
  isDark,
  onClose,
  onConfirm,
}: BookingModalProps) {
  const router = useRouter(); // 3. Initialized expo-router hook
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const pickupInputRef = useRef<any>(null);
  const suppressNextChangeRef = useRef(false);

  const [selectedPickup, setSelectedPickup] = useState<PlacePrediction | null>(
    null
  );
  const [pickupText, setPickupText] = useState("");
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);

  const [bookingFor, setBookingFor] = useState<BookingFor>("self");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const { theme } = useTheme();

  const isIOS = Platform.OS === "ios";

  const resetState = () => {
    setSelectedPickup(null);
    setPickupText("");
    setLocationDenied(false);
    setBookingFor("self");
    setFullName("");
    setPhoneNumber("");
    pickupInputRef.current?.setAddressText?.("");
  };

  const animateIn = () => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        friction: 10,
        tension: 70,
      }),
    ]).start();
  };

  const animateOutThen = (cb: () => void) => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start(cb);
  };

  const fetchUserLocation = async () => {
    setIsFetchingLocation(true);
    setLocationDenied(false);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocationDenied(true);
        setIsFetchingLocation(false);
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const address = await reverseGeocodeCoords(
        position.coords.latitude,
        position.coords.longitude
      );

      if (address) {
        suppressNextChangeRef.current = true;
        setSelectedPickup(address);
        setPickupText(address.description);
        pickupInputRef.current?.setAddressText?.(address.description);
      }
    } catch (e) {
      console.log("[Pickars] Location error:", e);
    } finally {
      setIsFetchingLocation(false);
    }
  };

  useEffect(() => {
    if (visible) {
      if (!isIOS) animateIn();
      if (!selectedPickup) fetchUserLocation();
    }
  }, [visible]);

  const handleClose = () => {
    Keyboard.dismiss();
    if (!isIOS) {
      animateOutThen(() => {
        resetState();
        onClose();
      });
    } else {
      resetState();
      onClose();
    }
  };

  const handleSelectPickup = (data: any, details: any = null) => {
    Keyboard.dismiss();
    suppressNextChangeRef.current = true;

    // Extract optional location coordinates if fetched details are present
    const lat = details?.geometry?.location?.lat;
    const lng = details?.geometry?.location?.lng;

    const prediction: PlacePrediction = {
      place_id: data.place_id,
      description: data.description,
      ...(lat && lng ? { latitude: lat, longitude: lng } : {}),
    };
    setSelectedPickup(prediction);
    setPickupText(data.description);
  };

  const handleCancelPickup = () => {
    Keyboard.dismiss();
    suppressNextChangeRef.current = true;
    setSelectedPickup(null);
    setPickupText("");
    locationDenied && setLocationDenied(false);
    pickupInputRef.current?.setAddressText?.("");
  };

  const hasPickup = !!selectedPickup || pickupText.trim().length > 3;
  const isSelf = bookingFor === "self";
  const canConfirm =
    hasPickup &&
    (isSelf || (fullName.trim().length > 0 && phoneNumber.trim().length > 0));

  const handleConfirm = () => {
    if (!canConfirm) return;

    const pickup: PlacePrediction =
      selectedPickup ??
      ({
        place_id: "manual-entry",
        description: pickupText.trim(),
        latitude: 4.8156, // Fallback defaults if typed without map selection
        longitude: 7.0499,
      } as PlacePrediction);

    const details: BookingDetails = {
      pickup,
      bookingFor,
      ...(isSelf
        ? {}
        : { fullName: fullName.trim(), phoneNumber: phoneNumber.trim() }),
    };

    const runNavigation = () => {
      resetState();
      onConfirm(details);

      // 4. Safely navigate pushing dynamic search parameters forward
      router.push({
        pathname: "/(book)/delivery_locations", // Replace with your exact route file path name
        params: {
          pickupAddress: pickup.description,
          pickupLatitude: pickup.latitude || 4.8156,
          pickupLongitude: pickup.longitude || 7.0499,
        },
      });
    };

    if (!isIOS) {
      animateOutThen(runNavigation);
    } else {
      onClose();
      runNavigation();
    }
  };

  const sheetContent = (
    <View style={[styles.bookingSheet, { backgroundColor: theme.newBg }]}>
      {!isIOS && (
        <View
          style={[
            styles.sheetHandle,
            {
              backgroundColor: isDark
                ? "rgba(255,255,255,0.15)"
                : "rgba(0,0,0,0.1)",
            },
          ]}
        />
      )}

      <View style={styles.bookingHeaderRow}>
        <AppText
          size={20}
          weight="bold"
          color={colors.textPrimary}
          style={{ letterSpacing: -0.4 }}
        >
          Where's your pickup?
        </AppText>
        <TouchableOpacity
          style={[
            styles.closeCircle,
            { backgroundColor: `${theme.primary}14` },
          ]}
          onPress={handleClose}
          activeOpacity={0.75}
        >
          <Ionicons name="close" size={18} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ marginTop: 18 }}
      >
        {/* PICKUP SEARCH CARD */}
        <View
          style={[
            styles.bentoCard,
            { backgroundColor: theme.background, borderColor: colors.border },
          ]}
        >
          <View style={styles.stopRow}>
            {/* Left rail indicator */}
            <View style={styles.stopRailCol}>
              <View
                style={[styles.stopDotOuter, { borderColor: colors.accent }]}
              >
                <View
                  style={[
                    styles.stopDotInner,
                    { backgroundColor: colors.accent },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.stopRailLine,
                  { backgroundColor: colors.border },
                ]}
              />
            </View>

            <View style={styles.pickupFieldWrap}>
              <AppText
                size={11}
                weight="bold"
                color={colors.textMuted}
                style={styles.pickupFieldLabel}
              >
                PICKUP LOCATION
              </AppText>

              <View style={styles.pickupInputRow}>
                <View style={{ flex: 1 }}>
                  <GooglePlacesAutocomplete
                    ref={pickupInputRef}
                    placeholder="Where should we pick you up?"
                    onPress={handleSelectPickup}
                    query={{
                      key: GOOGLE_PLACES_API_KEY,
                      language: "en",
                      components: "country:ng",
                    }}
                    fetchDetails={true}
                    debounce={350}
                    enablePoweredByContainer={false}
                    textInputProps={{
                      placeholderTextColor: colors.textMuted,
                      onChangeText: (text: string) => {
                        if (suppressNextChangeRef.current) {
                          suppressNextChangeRef.current = false;
                          setPickupText(text);
                          return;
                        }
                        setPickupText(text);
                        if (selectedPickup) setSelectedPickup(null);
                      },
                    }}
                    styles={{
                      container: { flex: 0 },
                      textInputContainer: {
                        backgroundColor: "transparent",
                        borderWidth: 0,
                        paddingHorizontal: 0,
                        height: 30,
                      },
                      textInput: {
                        backgroundColor: "transparent",
                        color: colors.textPrimary,
                        fontSize: 15,
                        fontWeight: "600",
                        height: 30,
                        paddingHorizontal: 0,
                      },
                      listView: {
                        backgroundColor: colors.surfaceAlt,
                        borderRadius: RADIUS.lg,
                        marginTop: 12,
                        borderWidth: 1,
                        borderColor: colors.border,
                        overflow: "hidden",
                      },
                      row: {
                        backgroundColor: colors.surfaceAlt,
                        padding: 14,
                      },
                      description: {
                        color: colors.textPrimary,
                        fontSize: 14,
                      },
                      separator: {
                        backgroundColor: colors.border,
                        height: StyleSheet.hairlineWidth,
                      },
                    }}
                  />
                </View>

                {isFetchingLocation && (
                  <ActivityIndicator
                    size="small"
                    color={colors.accent}
                    style={{ marginLeft: 8 }}
                  />
                )}
              </View>
            </View>
          </View>
        </View>

        {/* QUICK-ACTION CHIPS */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={fetchUserLocation}
            activeOpacity={0.7}
            disabled={isFetchingLocation}
            style={[
              styles.actionChip,
              { backgroundColor: `${theme.primary}14` },
            ]}
          >
            <Ionicons name="locate" size={13} color={theme.primary} />
            <AppText
              size={13}
              weight="bold"
              color={colors.accent}
              style={{ marginLeft: 6 }}
            >
              {isFetchingLocation ? "Locating…" : "Current Location"}
            </AppText>
          </TouchableOpacity>

          {pickupText.length > 0 && (
            <TouchableOpacity
              onPress={handleCancelPickup}
              activeOpacity={0.7}
              style={[
                styles.actionChip,
                { backgroundColor: `${theme.primary}14` },
              ]}
            >
              <AppText size={13} weight="bold" color={theme.primary}>
                Clear
              </AppText>
            </TouchableOpacity>
          )}
        </View>

        {locationDenied && (
          <View
            style={[styles.hintRow, { backgroundColor: colors.surfaceAlt }]}
          >
            <Ionicons
              name="information-circle-outline"
              size={16}
              color={colors.textMuted}
            />
            <AppText
              size={13}
              color={colors.textMuted}
              style={{ marginLeft: 8, flex: 1 }}
            >
              Location permission denied — please type your address above
              manually.
            </AppText>
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* FULL-WIDTH CONFIRM BAR */}
      <TouchableOpacity
        activeOpacity={0.9}
        disabled={!canConfirm}
        onPress={handleConfirm}
        style={[
          styles.confirmBar,
          {
            backgroundColor: canConfirm
              ? isDark
                ? "#FFFFFF"
                : "#111111"
              : colors.surfaceAlt,
          },
        ]}
      >
        <AppText
          size={16}
          weight="bold"
          color={
            canConfirm ? (isDark ? "#111111" : "#FFFFFF") : colors.textMuted
          }
        >
          {canConfirm ? "Proceed" : "Enter a pickup location"}
        </AppText>
      </TouchableOpacity>
    </View>
  );

  if (isIOS) {
    return (
      <Modal
        visible={visible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleClose}
      >
        <KeyboardAvoidingView
          style={[styles.modalRootIOS, { backgroundColor: colors.bg }]}
          behavior="padding"
        >
          {sheetContent}
        </KeyboardAvoidingView>
      </Modal>
    );
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={undefined}>
        <Animated.View
          style={[styles.modalBackdrop, { opacity: backdropOpacity }]}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={handleClose}
          />
        </Animated.View>

        <Animated.View
          style={{ transform: [{ translateY }], marginTop: "auto" }}
        >
          {sheetContent}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRootIOS: {
    flex: 1,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.pill,
    alignSelf: "center",
    marginBottom: 16,
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  bookingSheet: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: Platform.OS === "ios" ? 36 : 26,
    overflow: "hidden",
    height: "100%",
  },
  bookingHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bentoCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 16,
    marginBottom: 4,
  },
  stopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  stopRailCol: {
    width: 24,
    alignItems: "center",
    marginRight: 12,
    paddingTop: 12,
  },
  stopDotOuter: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  stopDotInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stopRailLine: {
    width: 2,
    height: 32,
    marginTop: 4,
    borderRadius: 1,
  },
  pickupFieldWrap: {
    flex: 1,
  },
  pickupFieldLabel: {
    letterSpacing: 0.8,
    marginBottom: 4,
    opacity: 0.7,
  },
  pickupInputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  hintRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    padding: 14,
    borderRadius: RADIUS.md,
  },
  confirmBar: {
    height: 54,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
});
