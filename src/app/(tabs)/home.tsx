import { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Platform,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  Animated,
  Easing,
} from "react-native";
import MapView, { PROVIDER_GOOGLE, Marker, Region } from "react-native-maps";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import axios from "axios";
import { useRouter } from "expo-router";
import { useDispatch } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { SidebarDrawer } from "@/components/modals/Sidebardrawer";
import { AppDispatch } from "@/api/store";
import { getUserProfile } from "@/api/User/userSlice";
import { BaseUrl } from "@/api/baseurl";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");
type BookingDetails = {
  pickup: any;
  bookingFor: any;
  fullName?: string;
  phoneNumber?: string;
};
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});

// Constants for push token registration
const NORMAL_PUSH_TOKEN_KEY = "push_token_registered";

// --- Helper Functions ---
const truncateLabel = (value: string, maxLength: number = 18): string =>
  !value
    ? ""
    : value.length > maxLength
    ? `${value.slice(0, maxLength).trimEnd()}...`
    : value;

// ---------------------------------------------------------------------------
// BRAND TOKENS — Primary color is #FF0000 (red). Separation comes from
// color, spacing, hairline borders, AND soft depth (shadow on iOS, elevation
// on Android) so surfaces feel lifted instead of flat.
// ---------------------------------------------------------------------------
const PRIMARY = "#FF0000";
const PRIMARY_DIM = "rgba(255, 0, 0, 0.14)";

// A fixed near-black "accent card" color, used deliberately the same in
// both themes, so it always reads as a deliberate high-contrast block.
const INK_CARD = "#121214";

function useBrandColors(isDark: boolean) {
  return {
    bg: isDark ? "#0B0B0D" : "#FFFFFF",
    surface: isDark ? "#1B1B1F" : "#F5F5F7",
    surfaceAlt: isDark ? "#141417" : "#EEEEF0",
    border: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)",
    textPrimary: isDark ? "#FFFFFF" : "#111111",
    textMuted: isDark ? "#8B8B93" : "#666666",
    accent: PRIMARY,
    accentDim: PRIMARY_DIM,
  };
}

// Depth helper — subtle on light mode, a faint red glow on dark mode so
// cards feel like they're lifted off the map rather than just tinted.
function useCardShadow(isDark: boolean) {
  return Platform.select({}) as object;
}

// Static layout tokens
const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

// Fallback map center — only used before we have any location fix at all
const PORT_HARCOURT_REGION: Region = {
  latitude: 4.8156,
  longitude: 7.0498,
  latitudeDelta: 0.06,
  longitudeDelta: 0.06,
};
const PORT_HARCOURT_LABEL = "Port Harcourt";

// Tight, street-level zoom once we have a real fix on the user
const FOCUSED_DELTA = 0.006;

// Rider pool with initials (no emojis)
const RIDER_POOL = [
  { id: "r1", latitude: 4.8201, longitude: 7.0455, initial: "A" },
  { id: "r2", latitude: 4.8109, longitude: 7.0532, initial: "J" },
  { id: "r3", latitude: 4.8175, longitude: 7.0601, initial: "K" },
  { id: "r4", latitude: 4.8072, longitude: 7.0421, initial: "M" },
  { id: "r5", latitude: 4.823, longitude: 7.051, initial: "W" },
];

const RIDER_COUNT_OPTIONS = [1, 3, 5];

function pickRandomRiders() {
  const count =
    RIDER_COUNT_OPTIONS[Math.floor(Math.random() * RIDER_COUNT_OPTIONS.length)];
  const shuffled = [...RIDER_POOL].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, RIDER_POOL.length));
}

// Turns coords into a short, human-readable area name (district > city > region)
async function resolveAreaLabel(coords: {
  latitude: number;
  longitude: number;
}): Promise<string | null> {
  try {
    const results = await Location.reverseGeocodeAsync(coords);
    const place = results[0];
    if (!place) return null;
    return (
      place.district || place.city || place.subregion || place.region || null
    );
  } catch (err) {
    console.log("[Pickars] Reverse geocode failed:", err);
    return null;
  }
}

const MAP_PROVIDER = PROVIDER_GOOGLE;

export default function PickarsHomeScreen() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const mapRef = useRef<MapView>(null);

  const [region, setRegion] = useState<Region>(PORT_HARCOURT_REGION);
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [areaLabel, setAreaLabel] = useState(PORT_HARCOURT_LABEL);
  const [locating, setLocating] = useState(true);
  const [sidebarVisible, setSidebarVisible] = useState(false);
  const [nearbyRiders] = useState(() => pickRandomRiders());
  const [bookingModalVisible, setBookingModalVisible] = useState(false);

  const colors = useBrandColors(isDark);
  const shadowStyle = useCardShadow(isDark);

  const sheetAnim = useRef(new Animated.Value(40)).current;
  const sheetOpacity = useRef(new Animated.Value(0)).current;

  // Breathing pulse for the "my location" marker
  const pulseAnim = useRef(new Animated.Value(0)).current;

  // Dynamic map style — always observes the active theme
  const mapStyle = isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE;

  // Entrance animation for bottom sheet
  useEffect(() => {
    Animated.parallel([
      Animated.spring(sheetAnim, {
        toValue: 0,
        useNativeDriver: true,
        friction: 9,
        tension: 60,
      }),
      Animated.timing(sheetOpacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // Breathing pulse loop — faint primary ring expanding/fading on the user's dot
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 2.6],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.32, 0],
  });

  // Get the user's real location — Port Harcourt is only ever a fallback
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setLocating(false);
          return;
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        const coords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };

        const nextRegion: Region = {
          ...coords,
          latitudeDelta: FOCUSED_DELTA,
          longitudeDelta: FOCUSED_DELTA,
        };

        setUserLocation(coords);
        setRegion(nextRegion);
        mapRef.current?.animateToRegion(nextRegion, 900);

        const label = await resolveAreaLabel(coords);
        if (label) setAreaLabel(label);
      } catch (err) {
        console.log(
          "[Pickars] Location error, falling back to PH center:",
          err
        );
      } finally {
        setLocating(false);
      }
    })();
  }, []);

  // ---------------------------------------------------------------------
  // Push token + user id registration.
  //
  // - registerForPushNotificationsAsync: gets the device's Expo push token.
  // - fetchUserId: gets the logged-in user's id via
  //   dispatch(getUserProfile() as any).unwrap() → profile?._id, exactly as
  //   requested — no useSelector anywhere.
  // - registerDeviceTokenWithBackend: only fires once both the token and
  //   the user id are available, and only once per install (guarded by
  //   NORMAL_PUSH_TOKEN_KEY in SecureStore).
  // ---------------------------------------------------------------------
  const registerForPushNotificationsAsync = async (): Promise<
    string | null
  > => {
    try {
      console.log("📱 Starting push notification registration...");

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "default",
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#FF231F7C",
        });
      }

      const { status: existingStatus } =
        await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== "granted") {
        console.warn("⚠️ Push permission not granted by user");
        return null;
      }

      const tokenData = await Notifications.getExpoPushTokenAsync();
      console.log("✅ Expo Push Token received:", tokenData.data);
      return tokenData.data;
    } catch (error) {
      console.error("❌ Error getting push token:", error);
      return null;
    }
  };

  const fetchUserId = async (): Promise<string | null> => {
    try {
      const profileRes = await dispatch(getUserProfile() as any).unwrap();
      const userId = profileRes?._id ?? null;
      if (!userId) {
        console.warn("⚠️ getUserProfile resolved without an _id");
      }
      return userId;
    } catch (error) {
      console.error(
        "❌ Failed to fetch user profile for push token setup:",
        error
      );
      return null;
    }
  };

  const registerDeviceTokenWithBackend = async (
    userId: string,
    deviceToken: string
  ) => {
    try {
      console.log("📤 Sending token to backend for user:", userId);
      await axios.post(
        `${BaseUrl}/api/v1/notification/push-notifications/android/register-device-token`,
        {
          userId,
          deviceToken,
          platform: Platform.OS,
        }
      );

      await SecureStore.setItemAsync(NORMAL_PUSH_TOKEN_KEY, "true");
      console.log("✅ Device token successfully registered with backend");
    } catch (error) {
      console.error("❌ Failed to register device token with backend:", error);
    }
  };

  useEffect(() => {
    (async () => {
      const alreadyRegistered = await SecureStore.getItemAsync(
        NORMAL_PUSH_TOKEN_KEY
      );
      if (alreadyRegistered) {
        console.log("📱 Push token already registered — skipping.");
        return;
      }

      const [token, userId] = await Promise.all([
        registerForPushNotificationsAsync(),
        fetchUserId(),
      ]);

      if (token && userId) {
        await registerDeviceTokenWithBackend(userId, token);
      } else if (token && !userId) {
        console.warn(
          "⚠️ Push token obtained but no user id available yet — skipping backend registration."
        );
      }
    })();
  }, []);

  const handleRecenter = async () => {
    try {
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      const nextRegion: Region = {
        ...coords,
        latitudeDelta: FOCUSED_DELTA,
        longitudeDelta: FOCUSED_DELTA,
      };
      setUserLocation(coords);
      mapRef.current?.animateToRegion(nextRegion, 600);

      const label = await resolveAreaLabel(coords);
      if (label) setAreaLabel(label);
    } catch (err) {
      console.log("[Pickars] Recenter failed:", err);
    }
  };

  const handleOpenBooking = () => router.push("/delivery_locations");

  // "Track Your Package" is intentionally LOCKED — feature isn't live yet.
  // No router call on purpose: this button must never navigate anywhere.
  // If/when the feature ships, swap this back to a router.push and restore
  // the enabled styling below.
  const handleTrackPackage = () => {
    // no-op — coming soon, nothing to navigate to yet
  };

  const handleConfirmBooking = (details: BookingDetails) => {
    // Details are already console.logged inside BookingModal;
    // this is where you'd kick off the real booking request/navigation.
    setBookingModalVisible(false);
  };

  const displayAreaLabel = truncateLabel(areaLabel);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        translucent
        backgroundColor="transparent"
      />

      {/* MAP */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={MAP_PROVIDER}
        initialRegion={region}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        customMapStyle={mapStyle}
      >
        {userLocation && (
          <Marker
            coordinate={userLocation}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges
            zIndex={20}
          >
            <View style={styles.pulseWrap}>
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    backgroundColor: colors.accent,
                    opacity: pulseOpacity,
                    transform: [{ scale: pulseScale }],
                  },
                ]}
              />
              <View
                style={[
                  styles.pulseCore,
                  { backgroundColor: colors.accent, borderColor: colors.bg },
                ]}
              />
            </View>
          </Marker>
        )}

        {nearbyRiders.map((rider) => (
          <Marker
            key={rider.id}
            coordinate={{
              latitude: rider.latitude,
              longitude: rider.longitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View
              style={[
                styles.riderMarkerRing,
                { borderColor: colors.accentDim },
              ]}
            >
              <View
                style={[
                  styles.riderMarker,
                  { borderColor: colors.accent, backgroundColor: colors.bg },
                ]}
              >
                <AppText
                  style={[styles.riderInitial, { color: colors.accent }]}
                >
                  {rider.initial}
                </AppText>
              </View>
            </View>
          </Marker>
        ))}
      </MapView>

      {/* Top fade so header/pills stay legible over any map tile */}
      <LinearGradient
        colors={
          isDark
            ? ["rgba(11,11,13,0.9)", "rgba(11,11,13,0)"]
            : ["rgba(255,255,255,0.88)", "rgba(255,255,255,0)"]
        }
        style={styles.topFade}
        pointerEvents="none"
      />

      {locating && (
        <View style={styles.mapLoadingOverlay} pointerEvents="none">
          <View
            style={[
              styles.mapLoadingPill,
              { backgroundColor: colors.surface, borderColor: colors.border },
              shadowStyle,
            ]}
          >
            <ActivityIndicator size="small" color={colors.accent} />
            <AppText
              size={13}
              weight="medium"
              color={colors.textPrimary}
              style={{ marginLeft: 8 }}
            >
              Finding you…
            </AppText>
          </View>
        </View>
      )}

      {/* FLOATING HEADER */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={[
            styles.roundIconButton,
            { backgroundColor: colors.surface, borderColor: colors.border },
            shadowStyle,
          ]}
          activeOpacity={0.8}
          onPress={() => setSidebarVisible(true)}
        >
          <Ionicons name="menu" size={20} color={colors.textPrimary} />
        </TouchableOpacity>

        <View
          style={[
            styles.brandPill,
            { backgroundColor: colors.surface, borderColor: colors.border },
            shadowStyle,
          ]}
        >
          <AppText
            size={15}
            weight="bold"
            color={colors.textPrimary}
            style={{ letterSpacing: -0.2 }}
          >
            Pickars
          </AppText>
          <View style={[styles.brandDot, { backgroundColor: colors.accent }]} />
          <AppText size={13} weight="semibold" color={colors.textMuted}>
            {displayAreaLabel}
          </AppText>
        </View>

        <TouchableOpacity
          style={[
            styles.roundIconButton,
            { backgroundColor: colors.surface, borderColor: colors.border },
            shadowStyle,
          ]}
          activeOpacity={0.8}
          onPress={() => {
            router.push("/(sidebar)/ride_history");
          }}
        >
          <Ionicons
            name="notifications-outline"
            size={20}
            color={colors.textPrimary}
          />
          <View
            style={[
              styles.notiDot,
              { backgroundColor: colors.accent, borderColor: colors.surface },
            ]}
          />
        </TouchableOpacity>
      </View>

      {/* NEARBY RIDERS BADGE */}
      <View
        style={[
          styles.ridersBadge,
          { backgroundColor: colors.surface, borderColor: colors.border },
          shadowStyle,
        ]}
      >
        <View style={styles.ridersAvatarStack}>
          {nearbyRiders.slice(0, 3).map((rider) => (
            <View
              key={rider.id}
              style={[
                styles.ridersAvatarDot,
                {
                  backgroundColor: colors.accent,
                  borderColor: colors.surface,
                },
              ]}
            >
              <AppText style={styles.ridersAvatarInitial}>
                {rider.initial}
              </AppText>
            </View>
          ))}
        </View>
        <AppText size={13} weight="bold" color={colors.textPrimary}>
          {nearbyRiders.length} {nearbyRiders.length === 1 ? "rider" : "riders"}{" "}
          nearby
        </AppText>
      </View>

      {/* RECENTER BUTTON */}
      <TouchableOpacity
        style={[
          styles.recenterButton,
          { backgroundColor: colors.surface, borderColor: colors.border },
          shadowStyle,
        ]}
        activeOpacity={0.85}
        onPress={handleRecenter}
      >
        <Ionicons name="locate" size={20} color={colors.accent} />
      </TouchableOpacity>

      {/* BOTTOM BOOKING SHEET */}
      <Animated.View
        style={[
          styles.bottomSheet,
          {
            backgroundColor: colors.bg,
            borderColor: colors.border,
            transform: [{ translateY: sheetAnim }],
            opacity: sheetOpacity,
          },
          shadowStyle,
        ]}
      >
        <View
          style={[
            styles.sheetHandle,
            {
              backgroundColor: isDark
                ? "rgba(255,255,255,0.15)"
                : "rgba(0,0,0,0.15)",
            },
          ]}
        />

        <AppText
          size={22}
          weight="bold"
          color={colors.textPrimary}
          style={{ letterSpacing: -0.5 }}
        >
          Find a Dispatch Rider
        </AppText>

        <AppText
          size={13}
          color={colors.textMuted}
          style={{ marginTop: 4, marginBottom: 16 }}
        >
          A nearby rider will be matched to you shortly
        </AppText>

        <TouchableOpacity
          activeOpacity={0.9}
          onPress={handleOpenBooking}
          style={{
            borderRadius: RADIUS.pill,
            overflow: "hidden",
            marginTop: 12,
            marginBottom: 12,
          }}
        >
          <LinearGradient
            colors={[INK_CARD, "#000000"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.ctaBar}
          >
            <LinearGradient
              colors={["#FF4433", PRIMARY]}
              style={styles.ctaCircle}
            >
              <Ionicons name="navigate" size={17} color="#FFFFFF" />
            </LinearGradient>
            <AppText
              size={15}
              weight="bold"
              color="#FFFFFF"
              style={{ flex: 1, marginLeft: 12 }}
            >
              Get a Dispatch Rider
            </AppText>
            <View style={styles.ctaCircleOutline}>
              <Ionicons name="arrow-forward" size={16} color="#000" />
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/*
          SECONDARY CTA — Track an existing package. LOCKED / Coming Soon.
          - disabled: no navigation ever fires, on any platform.
          - activeOpacity is set to 1 so it doesn't even flash a pressed
            state, reinforcing that it isn't tappable.
          - visual treatment is deliberately muted (dimmed icon circle,
            dashed border, lock glyph instead of a chevron) so it reads as
            inert at a glance instead of looking like a broken link.
        */}
        <View
          style={[
            styles.secondaryCtaBar,
            styles.secondaryCtaBarLocked,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            shadowStyle,
          ]}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={handleTrackPackage}
            disabled
            style={styles.secondaryCtaTouchable}
          >
            <View
              style={[
                styles.secondaryCtaCircle,
                styles.secondaryCtaCircleLocked,
              ]}
            >
              <Ionicons
                name="cube-outline"
                size={18}
                color={colors.textMuted}
              />
            </View>
            <AppText
              size={15}
              weight="bold"
              color={colors.textMuted}
              style={{ flex: 1, marginLeft: 12 }}
            >
              Track Your Package
            </AppText>

            <View
              style={[
                styles.comingSoonBadge,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons
                name="lock-closed"
                size={10}
                color={colors.textMuted}
                style={{ marginRight: 4 }}
              />
              <AppText
                size={11}
                weight="bold"
                color={colors.textMuted}
                style={{ letterSpacing: 0.3 }}
              >
                COMING SOON
              </AppText>
            </View>
          </TouchableOpacity>
        </View>
      </Animated.View>

      <SidebarDrawer
        visible={sidebarVisible}
        onClose={() => setSidebarVisible(false)}
      />
    </View>
  );
}

// Dark Map Style
const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#0e0e12" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8a8a92" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0e0e12" }] },
  {
    featureType: "administrative",
    elementType: "geometry",
    stylers: [{ color: "#2a2a30" }],
  },
  {
    featureType: "poi",
    elementType: "geometry",
    stylers: [{ color: "#1c1c1e" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#1c1c1e" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#2a2a30" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#232327" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#131318" }],
  },
];

// Light Map Style
const LIGHT_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#f8f8f8" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#555555" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f8f8f8" }] },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#e5e5e5" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#d0e4ff" }],
  },
];

const styles = StyleSheet.create({
  container: { flex: 1 },

  topFade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 170,
    zIndex: 5,
  },

  mapLoadingOverlay: {
    position: "absolute",
    top: SCREEN_HEIGHT * 0.4,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 10,
  },

  mapLoadingPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },

  headerRow: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : (StatusBar.currentHeight || 24) + 16,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 10,
  },

  roundIconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
  },

  notiDot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },

  brandPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    height: 44,
    borderRadius: RADIUS.pill,
    gap: 6,
    borderWidth: 1,
  },

  brandDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },

  ridersBadge: {
    position: "absolute",
    top: Platform.OS === "ios" ? 112 : (StatusBar.currentHeight || 24) + 74,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 8,
    paddingRight: 16,
    height: 40,
    borderRadius: RADIUS.pill,
    gap: 8,
    zIndex: 9,
    borderWidth: 1,
  },

  ridersAvatarStack: { flexDirection: "row", alignItems: "center" },
  ridersAvatarDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: -8,
  },

  ridersAvatarInitial: {
    fontSize: 11,
    fontWeight: "600",
    color: "#FFFFFF",
  },

  recenterButton: {
    position: "absolute",
    right: 16,
    bottom: SCREEN_HEIGHT * 0.42,
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
  },

  riderMarkerRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 5,
    justifyContent: "center",
    alignItems: "center",
  },

  riderMarker: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
  },

  riderInitial: {
    fontSize: 14,
    fontWeight: "600",
  },

  // Breathing "my location" marker
  pulseWrap: {
    width: 90,
    height: 90,
    justifyContent: "center",
    alignItems: "center",
  },
  pulseRing: {
    position: "absolute",
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  pulseCore: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    zIndex: 2,
  },

  bottomSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,

    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: Platform.OS === "ios" ? 38 : 28,
    borderTopWidth: 1,
  },

  sheetHandle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: "center",
    marginBottom: 18,
  },

  // CTA action bar
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingLeft: 8,
    paddingRight: 8,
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
    backgroundColor: "#fff",
  },

  // Secondary CTA — track package
  secondaryCtaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingLeft: 8,
    paddingRight: 16,
    height: 58,
    borderWidth: 1,
    marginBottom: 24,
  },
  // Locked / coming-soon variant: dashed border + no shadow lift, so it
  // visually recedes behind the primary CTA above it.
  secondaryCtaBarLocked: {
    borderStyle: "dashed",
    opacity: 0.9,
  },
  secondaryCtaTouchable: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    paddingRight: 8,
  },
  secondaryCtaCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: "center",
    alignItems: "center",
  },
  secondaryCtaCircleLocked: {
    backgroundColor: "rgba(120,120,128,0.14)",
  },
  comingSoonBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
});
