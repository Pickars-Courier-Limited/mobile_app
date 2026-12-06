import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { isActiveDark } from "@/theme/themedSheet";
import { themedSheet, tc, tbg, tbd } from "@/theme/themedSheet";
import { useState, useRef, useEffect, Fragment } from "react";
import {
  StyleSheet,
  View,
  Pressable,
  ScrollView,
  Platform,
  StatusBar,
  KeyboardAvoidingView,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAppDispatch } from "@/store/hooks";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/contexts/ToastContext";
import { AppText } from "@/components/texts/AppText";
import { AppTextInput } from "@/components/inputs/AppTextInput";
import { GooglePlacesAutocomplete } from "@/components/inputs/GooglePlacesAutocomplete";
import { calculateTotalDistancePrice } from "@/store/slices/rides";
import { GOOGLE_DIRECTIONS_API_KEY } from "@/utils/route";


type DeliveryDestination = {
  id: string;
  address: string;
  latitude: number;
  longitude: number;
  receiverName: string;
  phoneNumber: string;
  selectedPackages: string[];
  otherPackage?: string;
  phoneError?: string;
  addressError?: string;
};

type PickupLocation = {
  address: string;
  latitude: number;
  longitude: number;
};

/**
 * Same "Waybill" identity as the rest of the app. One thing is different
 * here on purpose: delivery stops are an actual ordered sequence — the
 * courier really does visit them in this order — so this is one of the few
 * places in the app where numbered markers (STOP 01, 02...) are earning
 * their keep rather than decorating a plain list. A dashed route line
 * stitches them together, same motif as the sidebar and the map pin.
 */
const ACCENT = "#FF0000";
const ACCENT_DIM = "rgba(255,0,0,0.071)";
const INK_CARD = "#111111";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

const PORT_HARCOURT_COORDS = "4.8156,7.0498";
const PORT_HARCOURT_RADIUS = "25000";

const PACKAGE_OPTIONS = [
  "Documents",
  "Food & Meals",
  "Clothing / Apparel",
  "Electronics",
  "Groceries",
  "Fragile / Box",
  "Others",
];

function useBrandColors(isDark: boolean) {
  return {
    bg: isDark ? "#000000" : "#FFFFFF",
    surface: isDark ? "#121212" : "#F4F4F4",
    surfaceAlt: isDark ? "#121212" : "#F4F4F4",
    border: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
    textPrimary: isDark ? "#FFFFFF" : "#111111",
    textMuted: isDark ? "#8E8E93" : "#666666",
    accent: ACCENT,
    accentDim: ACCENT_DIM,
  };
}

// --- SHIMMER EFFECT COMPONENT ---
function ShimmerPlaceholder({
  width,
  height,
  style,
}: {
  width: any;
  height: number;
  style?: any;
}) {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(animatedValue, {
        toValue: 1,
        duration: 1200,
        useNativeDriver: true,
      })
    ).start();
  }, [animatedValue]);

  const translateX = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, width],
  });

  return (
    <View
      style={[
        { width, height, backgroundColor: tbg("#E1E9EE"), overflow: "hidden" },
        style,
      ]}
    >
      <Animated.View style={{ flex: 1, transform: [{ translateX }] }}>
        <LinearGradient
          colors={isActiveDark() ? ["#121212", "#262626", "#121212"] : ["#F4F4F4", "#FFFFFF", "#F4F4F4"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

// --- FULL SCREEN SHIMMER LOADER ---
function ShimmerLoader() {
  return (
    <ScrollView style={styles.scrollBody}>
      {/* Pickup Card Shimmer */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: tbg("#FFFFFF"), marginBottom: 20 },
        ]}
      >
        <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
          <ShimmerPlaceholder
            width={30}
            height={30}
            style={{ borderRadius: 15 }}
          />
          <ShimmerPlaceholder
            width={150}
            height={20}
            style={{ borderRadius: 4 }}
          />
        </View>
        <ShimmerPlaceholder
          width="100%"
          height={52}
          style={{ borderRadius: 16 }}
        />
      </View>

      {/* Destination Card Shimmer */}
      <View style={[styles.destinationCard, { backgroundColor: tbg("#FFFFFF") }]}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <ShimmerPlaceholder
            width={120}
            height={24}
            style={{ borderRadius: 12 }}
          />
          <ShimmerPlaceholder
            width={24}
            height={24}
            style={{ borderRadius: 12 }}
          />
        </View>
        <ShimmerPlaceholder
          width={100}
          height={16}
          style={{ marginBottom: 10, borderRadius: 4 }}
        />
        <ShimmerPlaceholder
          width="100%"
          height={52}
          style={{ borderRadius: 16, marginBottom: 20 }}
        />
        <ShimmerPlaceholder
          width={110}
          height={16}
          style={{ marginBottom: 8, borderRadius: 4 }}
        />
        <ShimmerPlaceholder
          width="100%"
          height={50}
          style={{ borderRadius: 16, marginBottom: 12 }}
        />
        <ShimmerPlaceholder
          width={140}
          height={16}
          style={{ marginBottom: 8, borderRadius: 4 }}
        />
        <ShimmerPlaceholder
          width="100%"
          height={50}
          style={{ borderRadius: 16 }}
        />
      </View>
    </ScrollView>
  );
}

export default function DeliveryLocationsScreen() {
  const { isDark, theme } = useTheme();
  const colors = useBrandColors(isDark);
  const router = useRouter();
  const { addToast } = useToast();
  const dispatch = useAppDispatch();

  const pickupRef = useRef<any>(null);
  const destinationRefs = useRef<Record<string, any>>({});

  const [pickup, setPickup] = useState<PickupLocation>({
    address: "",
    latitude: 0,
    longitude: 0,
  });

  const [destinations, setDestinations] = useState<DeliveryDestination[]>([
    {
      id: "dest_1",
      address: "",
      latitude: 0,
      longitude: 0,
      receiverName: "",
      phoneNumber: "",
      selectedPackages: ["Documents"],
      otherPackage: "",
    },
  ]);

  const [showDestinations, setShowDestinations] = useState(false);
  const [isLoadingCalculatePrice, setIsLoadingCalculatePrice] = useState(false);

  useEffect(() => {
    if (pickup.address && pickup.latitude !== 0) {
      setShowDestinations(true);
    }
  }, [pickup.address, pickup.latitude]);

  const updatePickup = (updates: Partial<PickupLocation>) => {
    setPickup((prev) => ({ ...prev, ...updates }));
  };

  const clearPickup = () => {
    setPickup({ address: "", latitude: 0, longitude: 0 });
    pickupRef.current?.clear?.();
    setShowDestinations(false);
  };

  const updateDestination = (
    id: string,
    updates: Partial<DeliveryDestination>
  ) => {
    setDestinations((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...updates };
        if ("phoneNumber" in updates) {
          const num = updates.phoneNumber || "";
          next.phoneError =
            num.length > 0 && !/^0\d{10}$/.test(num)
              ? "Must be 11 digits starting with 0"
              : undefined;
        }
        return next;
      })
    );
  };

  const togglePackageSelection = (id: string, option: string) => {
    setDestinations((prev) =>
      prev.map((dest) => {
        if (dest.id !== id) return dest;
        let newSelected = [...(dest.selectedPackages || [])];

        if (option === "Others") {
          newSelected = newSelected.includes("Others")
            ? newSelected.filter((p) => p !== "Others")
            : [...newSelected, "Others"];
        } else {
          newSelected = newSelected.includes(option)
            ? newSelected.filter((p) => p !== option)
            : [...newSelected.filter((p) => p !== "Others"), option];
        }
        return { ...dest, selectedPackages: newSelected };
      })
    );
  };

  const clearDestination = (id: string) => {
    setDestinations((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              address: "",
              latitude: 0,
              longitude: 0,
              receiverName: "",
              phoneNumber: "",
              selectedPackages: ["Documents"],
              otherPackage: "",
              phoneError: undefined,
              addressError: undefined,
            }
          : item
      )
    );
    destinationRefs.current[id]?.clear?.();
  };

  const addDeliveryStop = () => {
    const newId = `dest_${Date.now()}`;
    setDestinations((prev) => [
      ...prev,
      {
        id: newId,
        address: "",
        latitude: 0,
        longitude: 0,
        receiverName: "",
        phoneNumber: "",
        selectedPackages: ["Documents"],
        otherPackage: "",
      },
    ]);
  };

  const removeDeliveryStop = (id: string) => {
    if (destinations.length === 1) return;
    setDestinations((prev) => prev.filter((d) => d.id !== id));
    delete destinationRefs.current[id];
  };

  const handleProceed = async () => {
    if (isLoadingCalculatePrice) return;
    let hasError = false;

    if (!pickup.address || pickup.latitude === 0) {
      addToast("Please select a valid pickup address", "error");
      hasError = true;
    }

    destinations.forEach((d) => {
      // Address check
      if (!d.address || d.latitude === 0) {
        updateDestination(d.id, {
          addressError: "Please select a valid address",
        });
        hasError = true;
      }
      // Phone check
      if (!/^0\d{10}$/.test(d.phoneNumber || "")) {
        updateDestination(d.id, {
          phoneError: "Invalid phone (11 digits, start with 0)",
        });
        hasError = true;
      }
      // NEW: Receiver Name check
      if (!d.receiverName || d.receiverName.trim().length === 0) {
        updateDestination(d.id, { nameError: "Receiver's name is required" });
        hasError = true;
      }
      // Package check
      if ((d.selectedPackages || []).length === 0) {
        addToast(
          "Please select at least one package type per destination",
          "error"
        );
        hasError = true;
      }
    });

    if (hasError) return;

    const transformedDeliveryLocations = destinations.map((location) => ({
      deliveryLatitude: location.latitude,
      deliveryLongitude: location.longitude,
      deliveryAddress: location.address,
      receiverName: location.receiverName,
      receiverPhoneNumber: location.phoneNumber,
      items: location.selectedPackages.map((packageName) => ({
        itemName:
          packageName === "Others"
            ? location.otherPackage || "Others"
            : packageName,
      })),
    }));

    const transformedPickupLocation = {
      pickupLatitude: pickup.latitude,
      pickupLongitude: pickup.longitude,
      pickupAddress: pickup.address,
    };

    const distanceDetails = {
      pickupLat: pickup.latitude,
      pickupLng: pickup.longitude,
      deliveryPoints: destinations.map((loc) => ({
        lat: loc.latitude,
        lng: loc.longitude,
      })),
    };

    try {
      setIsLoadingCalculatePrice(true);

      const result = await dispatch(
        calculateTotalDistancePrice(distanceDetails)
      ).unwrap();

      addToast("Calculated total distance and price!", "success");

      // --- DISPATCHED NAVIGATION PREVENTED; LOGGING PAYLOAD INSTEAD ---
      console.log(
        "SUCCESS! Payload that would be navigated to 'FindingDriver':",
        {
          deliveryLocations: transformedDeliveryLocations,
          pickupLocation: transformedPickupLocation,
          distance: result.distance,
          choices: result.choices,
        }
      );

      router.push({
        pathname: "/(book)/choose_an_option",
        params: {
          pickupLocation: JSON.stringify(transformedPickupLocation),
          deliveryLocations: JSON.stringify(transformedDeliveryLocations),
          choices: JSON.stringify(result.choices),
          rideHistory: JSON.stringify(result.rideHistory || null),
        },
      });
    } catch (error: any) {
      console.log("Error calculating distance and price:", error);
      addToast(
        error?.message ||
          "An error occurred while calculating the delivery price.",
        "error"
      );
    } finally {
      setIsLoadingCalculatePrice(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.newBg }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* HEADER */}
      <View
        style={[
          styles.header,
          { borderColor: tbd(colors.border, "border"), backgroundColor: theme.background },
        ]}
      >
        <GlassBackButton style={styles.backButton} />

        <View style={styles.headerTitleWrap}>
          <AppText
            size={10}
            weight="bold"
            color={tc(colors.accent)}
            style={[styles.monoText, { letterSpacing: 1.5 }]}
          >
            PICKARS
          </AppText>
          <AppText size={15} weight="bold" color={tc(colors.textPrimary)}>
            New Delivery
          </AppText>
        </View>

        <View style={{ width: 30 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        {isLoadingCalculatePrice ? (
          <ShimmerLoader />
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollBody}
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled
          >
            {/* PICKUP SECTION */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: theme.background, zIndex: 2000 },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <View
                  style={[
                    styles.sectionIconBubble,
                    { backgroundColor: tbg(colors.surfaceAlt, "surfaceAlt") },
                  ]}
                >
                  <Ionicons
                    name="storefront"
                    size={15}
                    color={tc(colors.textPrimary)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText
                    size={10}
                    weight="bold"
                    color={tc(colors.textMuted)}
                    style={[styles.monoText, { letterSpacing: 1 }]}
                  >
                    START
                  </AppText>
                  <AppText size={17} weight="bold" color={tc(colors.textPrimary)}>
                    Picking from?
                  </AppText>
                </View>
              </View>

              <View style={styles.autocompleteWrap}>
                <GooglePlacesAutocomplete
                  ref={pickupRef}
                  placeholder="Search your pickup location (shop, home, office...)"
                  onPress={(data: any, details: any) => {
                    const lat = details?.geometry?.location?.lat || 0;
                    const lng = details?.geometry?.location?.lng || 0;
                    updatePickup({
                      address: data.description,
                      latitude: lat,
                      longitude: lng,
                    });
                  }}
                  query={{
                    key: GOOGLE_DIRECTIONS_API_KEY,
                    language: "en",
                    components: "country:ng",
                    location: PORT_HARCOURT_COORDS,
                    radius: PORT_HARCOURT_RADIUS,
                    strictbounds: true,
                  }}
                  fetchDetails={true}
                  debounce={350}
                  enablePoweredByContainer={false}
                  listViewDisplayed="auto"
                  keyboardShouldPersistTaps="always"
                  textInputProps={{
                    placeholderTextColor: colors.textMuted,
                    defaultValue: pickup.address,
                  }}
                  styles={{
                    container: { flex: 0 },
                    textInput: {
                      fontFamily: "Lufga-Regular",
                      height: 52,
                      borderRadius: 16,
                      paddingHorizontal: 16,
                      backgroundColor: tbg(colors.surface, "surface"),
                      borderColor: tbd(colors.border, "border"),
                      color: tc(colors.textPrimary, "textPrimary"),
                      borderWidth: 1,
                      marginTop: 0,
                      fontSize: 13,
                    },
                    listView: {
                      position: "absolute",
                      top: 56,
                      left: 0,
                      right: 0,
                      backgroundColor: tbg(colors.surfaceAlt, "surfaceAlt"),
                      borderRadius: 16,
                      borderColor: tbd(colors.border, "border"),
                      borderWidth: 1,
                      zIndex: 3000,
                      elevation: 12,
                    },
                  }}
                />
              </View>

              {pickup.address && (
                <Pressable onPress={clearPickup} style={styles.clearBtn}>
                  <Ionicons
                    name="close-circle"
                    size={14}
                    color={tc(colors.accent)}
                  />
                  <AppText size={12} color={tc(colors.accent)}>
                    Clear Pickup
                  </AppText>
                </Pressable>
              )}
            </View>

            {/* DESTINATIONS SECTION - Auto shown after pickup */}
            {showDestinations && (
              <>
                <View style={[styles.titleContainer, { marginTop: 26 }]}>
                  <AppText size={17} weight="bold" color={tc(colors.textPrimary)}>
                    Sending to?
                  </AppText>
                </View>

                {destinations.map((dest, index) => (
                  <Fragment key={dest.id}>
                    {index > 0 && (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.stopConnector,
                          { borderLeftColor: tbd(colors.accent, "accent") },
                        ]}
                      />
                    )}
                    <DestinationCard
                      dest={dest}
                      index={index}
                      colors={colors}
                      showDelete={destinations.length > 1}
                      onDelete={removeDeliveryStop}
                      onUpdate={updateDestination}
                      onClear={clearDestination}
                      togglePackage={togglePackageSelection}
                      theme={theme}
                      zIndex={1000 - index}
                      registerRef={(ref: any) => {
                        if (ref) destinationRefs.current[dest.id] = ref;
                      }}
                    />
                  </Fragment>
                ))}

                <Pressable

                  style={[styles.addStopButton, { borderColor: tbd(colors.accent, "accent") }]}
                  onPress={addDeliveryStop}
                >
                  <Ionicons name="add-circle" size={22} color={tc(colors.accent)} />
                  <AppText size={15} weight="bold" color={tc(colors.accent)}>
                    Add Another Delivery Location
                  </AppText>
                </Pressable>
              </>
            )}
          </ScrollView>
        )}

        {showDestinations && (
          <View
            style={[
              styles.footerContainer,
              { backgroundColor: tbg(colors.bg, "bg"), borderColor: tbd(colors.border, "border") },
            ]}
          >
            <Pressable
              disabled={isLoadingCalculatePrice}
              onPress={handleProceed}
              style={{ borderRadius: RADIUS.pill, overflow: "hidden" }}
            >
              <LinearGradient
                colors={[INK_CARD, "#000000"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.ctaBar}
              >
                <LinearGradient
                  colors={["#ff0000", ACCENT]}
                  style={styles.ctaCircle}
                >
                  <Ionicons name="checkmark-done" size={17} color={tc("#FFFFFF")} />
                </LinearGradient>
                <AppText
                  size={15}
                  weight="bold"
                  color={tc("#FFFFFF")}
                  style={{ flex: 1, marginLeft: 12 }}
                >
                  {isLoadingCalculatePrice
                    ? "Calculating..."
                    : `Confirm Destinations (${destinations.length})`}
                </AppText>
                <View style={styles.ctaCircleOutline}>
                  <Ionicons name="arrow-forward" size={16} color={tc("#000")} />
                </View>
              </LinearGradient>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* FOOTER BAR ON SCREEN */}
    </View>
  );
}

// DestinationCard Component
function DestinationCard({
  dest,
  index,
  colors,
  showDelete,
  onDelete,
  onUpdate,
  onClear,
  togglePackage,
  registerRef,
  theme,
  zIndex,
}: any) {
  const hasAddress = dest.address && dest.latitude !== 0;
  const selectedPackages = dest.selectedPackages || [];
  const isOthersSelected = selectedPackages.includes("Others");
  const stopNumber = String(index + 1).padStart(2, "0");

  return (
    <View
      style={[
        styles.destinationCard,
        {
          backgroundColor: theme.background,
          borderColor: tbd(colors.border, "border"),
          zIndex,
        },
      ]}
    >
      <View style={styles.cardHeaderRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={[
              styles.stopCountBadge,
              { backgroundColor: tbg(colors.accentDim, "accentDim") },
            ]}
          >
            <AppText
              size={12}
              weight="bold"
              color={tc(colors.accent)}
              style={[styles.monoText, { letterSpacing: 0.5 }]}
            >
              STOP {stopNumber}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {hasAddress && (
            <Pressable onPress={() => onClear(dest.id)}>
              <Ionicons name="close-circle" size={18} color={tc(colors.accent)} />
            </Pressable>
          )}
          {showDelete && (
            <Pressable onPress={() => onDelete(dest.id)}>
              <Ionicons name="trash-outline" size={18} color={tc(colors.accent)} />
            </Pressable>
          )}
        </View>
      </View>

      <AppText size={14} weight="medium" color={tc(colors.textPrimary)}>
        Delivery Address
      </AppText>

      <View style={[styles.autocompleteWrap, { zIndex: zIndex + 500 }]}>
        <GooglePlacesAutocomplete
          ref={registerRef}
          placeholder="Search delivery location (customer's home, office...)"
          onPress={(data: any, details: any) => {
            const lat = details?.geometry?.location?.lat || 0;
            const lng = details?.geometry?.location?.lng || 0;
            onUpdate(dest.id, {
              address: data.description,
              latitude: lat,
              longitude: lng,
              addressError: undefined,
            });
          }}
          query={{
            key: GOOGLE_DIRECTIONS_API_KEY,
            language: "en",
            components: "country:ng",
            location: PORT_HARCOURT_COORDS,
            radius: PORT_HARCOURT_RADIUS,
            strictbounds: true,
          }}
          fetchDetails={true}
          debounce={350}
          enablePoweredByContainer={false}
          listViewDisplayed="auto"
          keyboardShouldPersistTaps="always"
          textInputProps={{
            placeholderTextColor: colors.textMuted,
            defaultValue: dest.address,
          }}
          styles={{
            container: { flex: 0 },
            textInput: {
                      fontFamily: "Lufga-Regular",
              height: 52,
              borderRadius: 16,
              paddingHorizontal: 16,
              backgroundColor: tbg(colors.surface, "surface"),
              borderColor: tbd(colors.border, "border"),
              color: tc(colors.textPrimary, "textPrimary"),
              borderWidth: 1,
              marginTop: 10,
              fontSize: 13,
            },
            listView: {
              position: "absolute",
              top: 66,
              left: 0,
              right: 0,
              backgroundColor: tbg(colors.surfaceAlt, "surfaceAlt"),
              borderRadius: 16,
              borderColor: tbd(colors.border, "border"),
              borderWidth: 1,
              zIndex: zIndex + 1000,
              elevation: 14,
            },
          }}
        />
      </View>

      {dest.addressError && (
        <AppText size={12} color={tc("#FF3B30")} style={{ marginTop: 6 }}>
          {dest.addressError}
        </AppText>
      )}

      {hasAddress && (
        <>
          <View style={{ gap: 6, marginTop: 24 }}>
            <AppTextInput
              label="Receiver's Phone Number"
              placeholder="08012345678"
              keyboardType="phone-pad"
              maxLength={11}
              value={dest.phoneNumber}
              error={dest.phoneError}
              onChangeText={(val: string) =>
                onUpdate(dest.id, { phoneNumber: val })
              }
            />
            <AppTextInput
              label="Receiver's Name"
              placeholder="Enter name"
              value={dest.receiverName}
              onChangeText={(val: string) =>
                onUpdate(dest.id, { receiverName: val })
              }
            />
          </View>

          <AppText
            size={14}
            weight="semibold"
            color={theme.text}
            style={{ marginTop: 14, marginBottom: 8 }}
          >
            What's in this delivery?
          </AppText>

          <View style={styles.chipContainer}>
            {PACKAGE_OPTIONS.map((opt) => {
              const isSelected = selectedPackages.includes(opt);
              return (
                <Pressable
                  key={opt}
                  onPress={() => togglePackage(dest.id, opt)}
                  style={[
                    styles.packageChip,
                    isSelected && styles.packageChipSelected,
                  ]}
                >
                  <AppText
                    style={[
                      styles.chipLabel,
                      isSelected && styles.chipLabelSelected,
                    ]}
                  >
                    {opt}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {isOthersSelected && (
            <AppTextInput
              label="Please specify"
              placeholder="Describe the item(s)"
              value={dest.otherPackage || ""}
              onChangeText={(val: string) =>
                onUpdate(dest.id, { otherPackage: val })
              }
              containerStyle={{
                paddingTop: 28,
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = themedSheet({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: Platform.OS === "ios" ? 54 : 16,
    paddingBottom: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  backButton: { padding: 4 },
  headerTitleWrap: { alignItems: "center" },
  monoText: {
    fontFamily: MONO,
  },
  scrollBody: { padding: 12, paddingBottom: 100 },
  sectionCard: {
    borderRadius: 22,
    padding: 14,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  sectionIconBubble: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  autocompleteWrap: {
    position: "relative",
  },
  titleContainer: { marginBottom: 6, marginTop: 10 },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    alignSelf: "flex-end",
    marginTop: 8,
  },
  destinationCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 18,
  },
  stopConnector: {
    height: 16,
    marginLeft: 30,
    marginBottom: -6,
    borderLeftWidth: 2,
    borderStyle: "dashed",
    opacity: 0.55,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  stopCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  chipContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  packageChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 30,
    backgroundColor: "#F5F7FA",
    borderColor: "#E5E9F0",
  },
  packageChipSelected: {
    backgroundColor: ACCENT,
    borderColor: ACCENT,
  },
  chipLabel: { fontSize: 13 },
  chipLabelSelected: { color: "#fff" },
  addStopButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderStyle: "dashed",
    borderRadius: 120,
    paddingVertical: 15,
    gap: 8,
  },
  footerContainer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
    borderTopWidth: 1,
  },
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingLeft: 8,
    paddingRight: 8,
    height: 62,
  },
  ctaCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  ctaCircleOutline: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
});
