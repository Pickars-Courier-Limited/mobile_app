import { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  ScrollView,
  Platform,
  StatusBar,
  Dimensions,
  Animated,
  Pressable,
} from "react-native";
import { useDispatch } from "react-redux";
import { useRouter, useLocalSearchParams } from "expo-router";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { AppDispatch } from "@/api/store"; // Make sure this path is correct
import { bookRide } from "@/api/Rides/Rides";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

/**
 * WAYBILL identity, all the way through this time: ink black + one
 * beacon-orange accent, monospace reserved for ticket-like data (pickup
 * eyebrow, stop counts, fares, the CTA). This screen is where the "ticket"
 * actually gets written up, so the paper/perforation motifs that used to
 * live only in the sidebar now show up here too — a torn divider between
 * the summary and the option list, a rubber-stamp surge badge, a stub-style
 * CTA with notched edges. Same bones as before, dressed properly.
 */
const ACCENT = "#FF0000"; // beacon-orange, corrected from plain red
const INK = "#17140F";
const KRAFT = "#FFF"; // warm paper tone for light mode
const KRAFT_DARK = "#FF000012";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

function useBrandColors(isDark: boolean) {
  return {
    bg: isDark ? "#0B0B0D" : KRAFT,
    surface: isDark ? KRAFT_DARK : "#FFFDF8",
    surfaceAlt: isDark ? "#242019" : "#EDE4D3",
    border: isDark ? "rgba(255,255,255,0.10)" : "rgba(23,20,15,0.14)",
    borderStrong: isDark ? "rgba(255,255,255,0.22)" : "rgba(23,20,15,0.35)",
    textPrimary: isDark ? "#FBF7EF" : INK,
    textMuted: isDark ? "#9C948050" : "#7A705C",
    accent: ACCENT,
    accentDim: "#FF5B1F14",
    stampInk: isDark ? "#FF8B5A" : "#B23A0E",
  };
}

const Shimmer = ({ style }: { style?: any }) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);
  return (
    <Animated.View
      style={[
        style,
        {
          backgroundColor: "#f4f4f4",
          opacity: shimmerAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0.4, 0.85],
          }),
        },
      ]}
    />
  );
};

// A torn-ticket divider: dashes with two "cut" notches on the ends.
const PerforationDivider = ({
  color,
  bgColor,
}: {
  color: string;
  bgColor: string;
}) => (
  <View style={styles.perfRow}>
    <View style={[styles.perfNotch, { backgroundColor: "#f4f4f4" }]} />
    <View style={styles.perfDashes}>
      {Array.from({ length: 26 }).map((_, i) => (
        <View key={i} style={[styles.perfDash, { backgroundColor: color }]} />
      ))}
    </View>
    <View style={[styles.perfNotch, { backgroundColor: "#f4f4f4" }]} />
  </View>
);

export default function ChooseAnOption() {
  const { isDark } = useTheme();
  const colors = useBrandColors(isDark);
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();

  const params = useLocalSearchParams();
  const pickupLocation = params.pickupLocation
    ? JSON.parse(params.pickupLocation as string)
    : null;
  const deliveryLocations = params.deliveryLocations
    ? JSON.parse(params.deliveryLocations as string)
    : [];
  const bikeOptions = params.choices
    ? JSON.parse(params.choices as string)
    : [];
  const isSurge = params.isSurge === "true";

  const [totalPrice, setTotalPrice] = useState<number>(0);
  const [selectedBike, setSelectedBike] = useState<string | null>(null);
  const [selectedBikeOptions, setSelectedBikeOptions] = useState<any>(null);
  const [isLoadingCalculatePrice, setIsLoadingCalculatePrice] = useState(true);
  const [isBooking, setIsBooking] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const stampAnim = useRef(new Animated.Value(0)).current;
  const scaleAnims = useRef<{ [key: string]: Animated.Value }>({}).current;

  const DUMMY_LAT = 4.8156;
  const DUMMY_LNG = 7.0498;
  const [mapLat, setMapLat] = useState(DUMMY_LAT);
  const [mapLng, setMapLng] = useState(DUMMY_LNG);

  bikeOptions.forEach((bike: any) => {
    if (!scaleAnims[bike.id]) scaleAnims[bike.id] = new Animated.Value(1);
  });

  useEffect(() => {
    setTimeout(() => {
      if (pickupLocation?.pickupLatitude) {
        setMapLat(pickupLocation.pickupLatitude);
        setMapLng(pickupLocation.pickupLongitude);
      }
      setIsLoadingCalculatePrice(false);
    }, 1200);
  }, [pickupLocation]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.4,
          duration: 1800,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  // Little "stamp thud" when a bike option gets selected.
  useEffect(() => {
    if (selectedBike) {
      stampAnim.setValue(0);
      Animated.spring(stampAnim, {
        toValue: 1,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }).start();
    }
  }, [selectedBike]);

  const handlePressIn = (id: string) => {
    if (scaleAnims[id])
      Animated.spring(scaleAnims[id], {
        toValue: 0.97,
        useNativeDriver: true,
      }).start();
  };

  const handlePressOut = (id: string) => {
    if (scaleAnims[id])
      Animated.spring(scaleAnims[id], {
        toValue: 1,
        friction: 5,
        tension: 40,
        useNativeDriver: true,
      }).start();
  };

  const handleProceed = () => {
    if (!selectedBikeOptions) return;

    setIsBooking(true);

    const rideDetails = {
      pickup: pickupLocation,
      deliveryDropoff: deliveryLocations,
      typeOfVehicle: selectedBikeOptions,
      totalPrice: totalPrice,
      rideHistory: [],
    };

    dispatch(bookRide(rideDetails) as any)
      .then((response: any) => {
        if (response.payload?.success) {
          router.push({
            pathname: "/finding_rider",
            params: {
              ride_id: response.payload.rideRequest?._id,
              useSocketHere: 'YES'
            },
          });
        } else {
          console.error("Booking failed", response);
        }
      })
      .catch((error: any) => {
        console.error("Booking error:", error);
      })
      .finally(() => {
        setIsBooking(false);
      });
  };

  const getVehicleIcon = (title: string, isSelected: boolean) => {
    const iconColor = isSelected ? colors.accent : colors.textMuted;
    return title.toLowerCase().includes("bike") ? (
      <Ionicons name="bicycle-outline" size={24} color={iconColor} />
    ) : (
      <Ionicons name="cube-outline" size={24} color={iconColor} />
    );
  };

  const isCtaDisabled =
    isLoadingCalculatePrice || !selectedBike || isSurge || isBooking;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        translucent
        backgroundColor="transparent"
      />

      <MapView
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        region={{
          latitude: mapLat,
          longitude: mapLng,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        }}
      >
        <Marker coordinate={{ latitude: mapLat, longitude: mapLng }}>
          <View style={styles.markerContainer}>
            <Animated.View
              style={[
                styles.pulse,
                {
                  backgroundColor: colors.accentDim,
                  transform: [{ scale: pulseAnim }],
                },
              ]}
            />
            <View style={[styles.markerPin, { backgroundColor: INK }]}>
              <View
                style={[
                  styles.markerPinCore,
                  { backgroundColor: colors.accent },
                ]}
              />
            </View>
          </View>
        </Marker>
      </MapView>

      <TouchableOpacity
        activeOpacity={0.8}
        style={[
          styles.backBtn,
          { backgroundColor: colors.surface, borderColor: colors.borderStrong },
        ]}
        onPress={() => router.back()}
      >
        <Ionicons name="arrow-back" color={colors.textPrimary} size={20} />
      </TouchableOpacity>

      {isSurge && (
        <View style={styles.surgeWrap}>
          <View style={styles.stampBadge}>
            <Ionicons name="warning-outline" size={20} color="#fff" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <AppText
                size={13}
                weight="bold"
                color="#fff"
                style={[styles.monoText, { letterSpacing: 1.5 }]}
              >
                SURGE · 45% OVER BASE
              </AppText>
              <AppText
                size={11}
                color="#fff"
                style={{ opacity: 0.85, marginTop: 2 }}
              >
                Demand is high right now — fares reflect it.
              </AppText>
            </View>
          </View>
        </View>
      )}

      <View style={[styles.bottomCard, { backgroundColor: "#f4f4f4" }]}>
        <View
          style={[styles.dragHandle, { backgroundColor: colors.borderStrong }]}
        />

        <View
          style={[
            styles.summaryContainer,
            { backgroundColor: colors.bg, borderColor: colors.border },
          ]}
        >
          <AppText
            size={12}
            weight="bold"
            color={colors.textMuted}
            style={[styles.monoText, { letterSpacing: 2, marginBottom: 8 }]}
          >
            PICKUP
          </AppText>
          <View style={styles.addressRow}>
            <View style={[styles.iconCircle, { backgroundColor: INK }]}>
              <Ionicons name="location" color={colors.accent} size={16} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText
                size={14}
                weight="bold"
                color={colors.textPrimary}
                numberOfLines={2}
              >
                {pickupLocation?.pickupAddress || "Port Harcourt, Rivers"}
              </AppText>
            </View>
            {deliveryLocations.length > 0 && (
              <View
                style={[styles.stopBadge, { borderColor: INK, marginLeft: 6 }]}
              >
                <AppText
                  size={10}
                  weight="bold"
                  color={INK}
                  style={styles.monoText}
                >
                  {deliveryLocations.length}{" "}
                  {deliveryLocations.length > 1 ? "STOPS" : "STOP"}
                </AppText>
              </View>
            )}
          </View>
        </View>

        <View style={styles.sectionTitleRow}>
          <AppText size={15} weight="bold" color={colors.textPrimary}>
            Delivery Options
          </AppText>
          <AppText
            size={10}
            color={colors.textMuted}
            style={[styles.monoText, { letterSpacing: 1 }]}
          >
            SELECT ONE
          </AppText>
        </View>

        <PerforationDivider
          color={colors.borderStrong}
          bgColor={colors.surface}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {isLoadingCalculatePrice
            ? Array.from({ length: 3 }).map((_, i) => (
                <View
                  key={i as any}
                  style={[
                    styles.optionCard,
                    { backgroundColor: '#fff', borderColor: '#fff' },
                  ]}
                >
                  <Shimmer
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      marginRight: 14,
                    }}
                  />
                  <View style={{ flex: 1 }}>
                    <Shimmer
                      style={{
                        height: 16,
                        width: "50%",
                        borderRadius: 6,
                        marginBottom: 8,
                      }}
                    />
                    <Shimmer
                      style={{ height: 12, width: "80%", borderRadius: 6 }}
                    />
                  </View>
                  <Shimmer style={{ height: 20, width: 60, borderRadius: 6 }} />
                </View>
              ))
            : bikeOptions.map((bike: any) => {
                const isSelected = selectedBike === bike.id;
                const isEnabled = bike.enabled !== false;
                const stopsMultiplier = deliveryLocations.length || 1;
                const price = bike.price * stopsMultiplier;
                const currentScale =
                  scaleAnims[bike.id] || new Animated.Value(1);

                return (
                  <Animated.View
                    key={bike.id}
                    style={{ transform: [{ scale: currentScale }] }}
                  >
                    <Pressable
                      onPressIn={() => isEnabled && handlePressIn(bike.id)}
                      onPressOut={() => isEnabled && handlePressOut(bike.id)}
                      style={[
                        styles.optionCard,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                        isSelected && {
                          borderColor: colors.accent,
                          backgroundColor: colors.accentDim,
                          borderStyle: "dashed",
                        },
                        !isEnabled && { opacity: 0.5 },
                      ]}
                      onPress={() => {
                        if (!isEnabled) return;
                        setSelectedBike(bike.id);
                        setSelectedBikeOptions(bike);
                        setTotalPrice(price);
                      }}
                      disabled={!isEnabled}
                    >
                      {isSelected && (
                        <Animated.View
                          style={[
                            styles.stampMark,
                            {
                              borderColor:'red',
                              opacity: stampAnim,
                              transform: [
                                { rotate: "-12deg" },
                                {
                                  scale: stampAnim.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [1.6, 1],
                                  }),
                                },
                              ],
                            },
                          ]}
                        >
                          <AppText
                            size={10}
                            weight="bold"
                            color={'#fff'}
                            style={[
                              styles.monoText,
                              {
                                fontWeight: 900,
                              },
                            ]}
                          >
                            YOUR PICK
                          </AppText>
                        </Animated.View>
                      )}
                      <View style={styles.optionLeft}>
                        <View
                          style={[
                            styles.iconWrapper,
                            { backgroundColor: "#F4F4F4" },
                            isSelected && { backgroundColor: INK },
                          ]}
                        >
                          {getVehicleIcon(bike.title, isSelected)}
                        </View>
                        <View style={styles.optionInfo}>
                          <AppText
                            size={16}
                            weight="bold"
                            color={colors.textPrimary}
                          >
                            {bike.title}
                          </AppText>
                          <AppText
                            size={12}
                            color={colors.textMuted}
                            numberOfLines={1}
                            style={{ marginTop: 2 }}
                          >
                            {bike.description}
                          </AppText>
                        </View>
                      </View>
                      <View style={styles.optionRight}>
                        <AppText
                          size={20}
                          weight="bold"
                          color={
                            isSelected ? colors.accent : colors.textPrimary
                          }
                          style={styles.monoText}
                        >
                          ₦{price.toLocaleString()}
                        </AppText>
                      </View>
                    </Pressable>
                  </Animated.View>
                );
              })}

          <View style={styles.footerContainer}>
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={isCtaDisabled}
              onPress={handleProceed}
              style={{ borderRadius: RADIUS.pill }}
            >
              <View
                style={[styles.stubWrap, isCtaDisabled && { opacity: 0.5 }]}
              >
                <LinearGradient
                  colors={[INK, "#000000"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.ctaBar}
                >
                  <LinearGradient
                    colors={[ACCENT, "#D6440F"]}
                    style={styles.ctaCircle}
                  >
                    <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
                  </LinearGradient>
                  <AppText
                    size={14}
                    weight="bold"
                    color="#FFFFFF"
                    style={[
                      styles.monoText,
                      { flex: 1, marginLeft: 14, letterSpacing: 0.5 },
                    ]}
                  >
                    {isBooking
                      ? "DISPATCHING..."
                      : isSurge
                      ? "SERVICE UNAVAILABLE"
                      : isCtaDisabled
                      ? "SELECT AN OPTION"
                      : "CONFIRM & DISPATCH"}
                  </AppText>
                  <View style={styles.ctaCircleOutline}>
                    <Ionicons name="arrow-forward" size={16} color={INK} />
                  </View>
                </LinearGradient>
                {/* torn-stub notches */}
                <View
                  style={[
                    styles.stubNotch,
                    styles.stubNotchLeft,
                    { backgroundColor: colors.surface },
                  ]}
                />
                <View
                  style={[
                    styles.stubNotch,
                    styles.stubNotchRight,
                    { backgroundColor: colors.surface },
                  ]}
                />
              </View>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.45,
    position: "absolute",
    top: 0,
  },
  backBtn: {
    position: "absolute",
    top: Platform.OS === "ios" ? 54 : 36,
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  surgeWrap: {
    position: "absolute",
    top: Platform.OS === "ios" ? 100 : 80,
    left: 16,
    right: 16,
    zIndex: 20,
    alignItems: "flex-start",
  },
  stampBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#000",

    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    transform: [{ rotate: "-1.5deg" }],
    width: "100%",
  },
  markerContainer: {
    alignItems: "center",
    justifyContent: "center",
    width: 50,
    height: 50,
  },
  pulse: { position: "absolute", width: 40, height: 40, borderRadius: 20 },
  markerPin: {
    width: 26,
    height: 26,
    borderRadius: 64,
    justifyContent: "center",
    alignItems: "center",
    transform: [{ rotate: "45deg" }],
  },
  markerPinCore: {
    width: 10,
    height: 10,
    borderRadius: 64,
  },
  bottomCard: {
    position: "absolute",
    bottom: 0,
    width: SCREEN_WIDTH,
    maxHeight: SCREEN_HEIGHT * 0.75,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: 16,
    paddingTop: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 15,
  },
  dragHandle: {
    width: 40,
    height: 5,
    borderRadius: 2.5,
    alignSelf: "center",
    marginBottom: 16,
  },
  monoText: {
    fontFamily: MONO,
  },
  summaryContainer: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: RADIUS.md,
    padding: 14,
    marginBottom: 16,
  },
  addressRow: { flexDirection: "row", alignItems: "center" },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  stopBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
    marginBottom: 8,
  },
  perfRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    height: 24,
    borderStyle: "dashed",
  },
  perfDashes: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  perfDash: {
    width: 6,
    height: 1.5,
    borderRadius: 1,
    opacity: 0.6,
  },
  perfNotch: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginHorizontal: -6,
    zIndex: 2,
  },
  scrollContent: { paddingBottom: 20 },
  optionCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    marginBottom: 10,
    overflow: "hidden",
    borderStyle: "dashed",
  },
  stampMark: {
    position: "absolute",
    bottom: 10,
    right: 10,
    borderWidth: 1.5,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    zIndex: 5,
    backgroundColor:'red'
  },
  optionLeft: { flexDirection: "row", alignItems: "center", flex: 1 },
  iconWrapper: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.sm,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  optionInfo: { flex: 1, paddingRight: 8 },
  optionRight: {
    flexDirection: "row",
  },
  footerContainer: {
    marginTop: 6,
    paddingBottom: Platform.OS === "ios" ? 48 : 48,
  },
  stubWrap: {
    position: "relative",
    borderRadius: RADIUS.pill,
  },
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    height: 60,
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
    backgroundColor: "#FFFFFF",
  },
  stubNotch: {
    position: "absolute",
    top: "50%",
    marginTop: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  stubNotchLeft: { left: -8 },
  stubNotchRight: { right: -8 },
});
