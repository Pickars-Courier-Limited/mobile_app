import { useCallback, useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  Platform,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  Animated,
  Easing,
} from "react-native";
import MapView, { PROVIDER_GOOGLE, Marker, Region } from "react-native-maps";
import * as Location from "expo-location";
import axios from "axios";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { SidebarDrawer } from "@/components/modals/Sidebardrawer";
import { LiquidGlassButton } from "@/components/ui/LiquidGlass";
import { ActiveRidesBanner } from "@/components/home/ActiveRidesBanner";
import { SupportHubSheet } from "@/components/support/SupportHubSheet";
import { supportApi } from "@/services/api/support.api";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import { BaseUrl } from "@/config/env";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

const PRIMARY = "#FF0000";
const PRIMARY_DIM = "rgba(255,0,0,0.14)";
const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

const PORT_HARCOURT_REGION: Region = {
  latitude: 4.8156,
  longitude: 7.0498,
  latitudeDelta: 0.06,
  longitudeDelta: 0.06,
};

const PORT_HARCOURT_LABEL = "Port Harcourt";
const FOCUSED_DELTA = 0.006;

const truncateLabel = (value: string, maxLength: number = 18): string =>
  !value
    ? ""
    : value.length > maxLength
      ? `${value.slice(0, maxLength).trimEnd()}...`
      : value;

function useBrandColors(theme: any, isDark: boolean) {
  return {
    bg: theme?.background ?? (isDark ? "#000000" : "#FFFFFF"),
    surface: theme?.surface ?? (isDark ? "#121212" : "#F4F4F4"),
    surfaceAlt: theme?.surfaceAlt ?? (isDark ? "#1C1C1E" : "#EFEFF4"),
    border:
      theme?.border ?? (isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)"),
    textPrimary: theme?.text ?? (isDark ? "#FFFFFF" : "#111111"),
    textMuted: theme?.muted ?? (isDark ? "#8E8E93" : "#666666"),
    accent: theme?.primary ?? PRIMARY,
    accentDim: PRIMARY_DIM,
  };
}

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
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportUnread, setSupportUnread] = useState(0);
  const refreshSupportUnread = useCallback(() => {
    supportApi
      .mine()
      .then((t) => setSupportUnread(t.reduce((n, x) => n + (x.unread || 0), 0)))
      .catch(() => undefined);
  }, []);
  useFocusEffect(refreshSupportUnread);

  const { theme, isDark } = useTheme();
  const colors = useBrandColors(theme, isDark);
  const router = useRouter();
  const mapRef = useRef<MapView>(null);

  const [region, setRegion] = useState<Region>(PORT_HARCOURT_REGION);
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [areaLabel, setAreaLabel] = useState(PORT_HARCOURT_LABEL);
  const [locating, setLocating] = useState(true);
  const [sidebarVisible, setSidebarVisible] = useState(false);

  const sheetAnim = useRef(new Animated.Value(40)).current;
  const sheetOpacity = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  const mapStyle = isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE;

  const [promptVisible, setPromptVisible] = useState(false);
  const [promptConfig, setPromptConfig] = useState<{
    title: string;
    message?: string;
    confirmLabel?: string;
    eyebrow?: string;
    danger?: boolean;
  }>({ title: "" });

  const showPrompt = (config: {
    title: string;
    message?: string;
    confirmLabel?: string;
    eyebrow?: string;
    danger?: boolean;
  }) => {
    setPromptConfig(config);
    setPromptVisible(true);
  };

  const closePrompt = () => setPromptVisible(false);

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
  }, [sheetAnim, sheetOpacity]);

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
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 2.6],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.32, 0],
  });

  const [isDispatcherActive, setIsDispatcherActive] = useState<boolean>(false);

  const fetchDispatcherStatus = useCallback(async () => {
    const targetUrl = `${BaseUrl}/api/v1/notification/what-is-the-status`;
    try {
      const res = await axios.get(targetUrl);
      const isActive = res?.data?.active;
      if (typeof isActive === "boolean") {
        setIsDispatcherActive(isActive);
      }
    } catch {
      setIsDispatcherActive(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchDispatcherStatus();
    }, [fetchDispatcherStatus]),
  );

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
          err,
        );
      } finally {
        setLocating(false);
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
  const handleTrackPackage = () => {};

  const _displayAreaLabel = truncateLabel(areaLabel);

  const ctaBgColors: [string, string] = isDispatcherActive
    ? isDark
      ? ["#FFFFFF", "#F2F2F7"]
      : ["#111111", "#000000"]
    : isDark
      ? ["#262626", "#1C1C1E"]
      : ["#E5E5EA", "#D1D1D6"];

  const ctaTextColor = isDispatcherActive
    ? isDark
      ? "#000000"
      : "#FFFFFF"
    : isDark
      ? "#AEAEB2"
      : "#636366";

  const ctaArrowBg = isDispatcherActive
    ? isDark
      ? "#111111"
      : "#FFFFFF"
    : isDark
      ? "#3A3A3C"
      : "#C7C7CC";

  const ctaArrowColor = isDispatcherActive
    ? isDark
      ? "#FFFFFF"
      : "#000000"
    : isDark
      ? "#AEAEB2"
      : "#636366";

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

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
        userInterfaceStyle={isDark ? "dark" : "light"}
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
                  {
                    backgroundColor: colors.accent,
                    borderColor: colors.bg,
                  },
                ]}
              />
            </View>
          </Marker>
        )}
      </MapView>

      {/* Top fade so header/pills stay legible over any map tile */}
      <LinearGradient
        colors={
          isDark
            ? ["rgba(0,0,0,0.88)", "rgba(0,0,0,0)"]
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
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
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
        <LiquidGlassButton
          style={[styles.roundIconButton, { borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          onPress={() => {
            fetchDispatcherStatus();
            setSidebarVisible(true);
          }}
        >
          <Ionicons name="menu" size={20} color={colors.textPrimary} />
        </LiquidGlassButton>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {/* Support — right before the bell */}
          <LiquidGlassButton
            style={[styles.roundIconButton, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel="Support"
            onPress={() => setSupportOpen(true)}
          >
            <Ionicons
              name="headset-outline"
              size={20}
              color={colors.textPrimary}
            />
            {supportUnread > 0 && (
              <View
                style={[
                  styles.notiDot,
                  {
                    backgroundColor: colors.accent,
                    borderColor: colors.bg,
                  },
                ]}
              />
            )}
          </LiquidGlassButton>

          <LiquidGlassButton
            style={[styles.roundIconButton, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel="Your rides"
            onPress={() => router.push("/(sidebar)/ride_history")}
          >
            <Ionicons
              name="notifications-outline"
              size={20}
              color={colors.textPrimary}
            />
            <View
              style={[
                styles.notiDot,
                {
                  backgroundColor: colors.accent,
                  borderColor: colors.bg,
                },
              ]}
            />
          </LiquidGlassButton>
        </View>
      </View>

      <SupportHubSheet
        visible={supportOpen}
        onClose={() => {
          setSupportOpen(false);
          refreshSupportUnread();
        }}
      />

      {/* ONGOING RIDES */}
      <ActiveRidesBanner colors={colors} style={styles.activeRides} />

      {/* RECENTER BUTTON */}
      <LiquidGlassButton
        style={[styles.recenterButton, { borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel="Recenter map"
        onPress={handleRecenter}
      >
        <Ionicons name="locate" size={20} color={colors.accent} />
      </LiquidGlassButton>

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
        ]}
      >
        <View
          style={[
            styles.sheetHandle,
            {
              backgroundColor: isDark
                ? "rgba(255,255,255,0.2)"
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
          Send your Package(s)
        </AppText>
        <AppText
          size={13}
          color={colors.textMuted}
          style={{ marginTop: 4, marginBottom: 16 }}
        >
          A nearby rider will be matched to you shortly
        </AppText>

        <Pressable
          onPress={
            isDispatcherActive
              ? handleOpenBooking
              : () =>
                  showPrompt({
                    title: "No Riders at the moment",
                    message: "Dispatch services are currently inactive.",
                    confirmLabel: "Thank You!",
                  })
          }
          style={({ pressed }) => ({
            borderRadius: RADIUS.pill,
            overflow: "hidden",
            marginTop: 12,
            marginBottom: 12,
            opacity: isDispatcherActive ? (pressed ? 0.9 : 1) : 0.85,
          })}
        >
          <LinearGradient
            colors={ctaBgColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.ctaBar}
          >
            <LinearGradient
              colors={
                isDispatcherActive
                  ? [colors.accent, colors.accent]
                  : isDark
                    ? ["#3A3A3C", "#2C2C2E"]
                    : ["#C7C7CC", "#AEAEB2"]
              }
              style={styles.ctaCircle}
            >
              <Ionicons
                name={isDispatcherActive ? "navigate" : "ban-outline"}
                size={17}
                color={isDispatcherActive ? "#FFFFFF" : ctaArrowColor}
              />
            </LinearGradient>

            <Text
              style={{
                flex: 1,
                marginLeft: 12,
                fontSize: 15,
                fontFamily: "Lufga-Bold",
                color: ctaTextColor,
              }}
            >
              {isDispatcherActive
                ? "Get a Dispatch Rider"
                : "No Riders Available"}
            </Text>

            <View
              style={[styles.ctaCircleOutline, { backgroundColor: ctaArrowBg }]}
            >
              <Ionicons
                name={
                  isDispatcherActive ? "arrow-forward" : "lock-closed-outline"
                }
                size={16}
                color={ctaArrowColor}
              />
            </View>
          </LinearGradient>
        </Pressable>

        {/* SECONDARY CTA — Locked / Coming Soon */}
        <View
          style={[
            styles.secondaryCtaBar,
            styles.secondaryCtaBarLocked,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Pressable
            onPress={handleTrackPackage}
            disabled
            style={styles.secondaryCtaTouchable}
          >
            <View
              style={[
                styles.secondaryCtaCircle,
                {
                  backgroundColor: isDark
                    ? "rgba(255,255,255,0.08)"
                    : "rgba(0,0,0,0.06)",
                },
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
                  backgroundColor: colors.surfaceAlt,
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
          </Pressable>
        </View>
      </Animated.View>

      <SidebarDrawer
        visible={sidebarVisible}
        onClose={() => setSidebarVisible(false)}
      />

      <BottomPrompt
        visible={promptVisible}
        onRequestClose={closePrompt}
        title={promptConfig.title}
        message={promptConfig.message}
        confirmLabel={promptConfig.confirmLabel ?? "OK"}
        eyebrow="NO RIDERS FOUND"
        danger
        hideCancel
        onConfirm={closePrompt}
      />
    </View>
  );
}

const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#121212" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8a8a92" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#121212" }] },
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
  activeRides: {
    position: "absolute",
    top:
      (Platform.OS === "ios" ? 56 : (StatusBar.currentHeight || 24) + 16) + 56,
    left: 16,
    right: 16,
    zIndex: 11,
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
  },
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
  comingSoonBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
});
