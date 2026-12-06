import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import { Animated, Platform, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRef, useEffect } from "react";

// --- TYPES ---
export type LatLng = { latitude: number; longitude: number };
export type Phase =
  | "pairing"
  | "accepted"
  | "started"
  | "completed"
  | "cancelled"
  | "timeout";

// --- CONSTANTS ---
export const GOOGLE_DIRECTIONS_API_KEY =
  "AIzaSyDEA03t46Rxy4uqPY7hcQmqyfU7uPpkh2c";
export const INK = "#111111";
export const ACCENT = "#FF0000";
export const ACCENT_DIM = "rgba(255,0,0,0.031)";
export const PAGE_BG = "#FFFFFF";
export const SEARCH_TIMEOUT_SECONDS = 60;

export const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});

export const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

// Styles
export const CARD_BG = "#F4F4F4";
export const CARD_SURFACE = "rgba(23,20,15,0.04)";
export const SUCCESS = "#16A34A";
export const SUCCESS_DIM = "rgba(22,163,74,0.10)";
export const DANGER = "#FF0000";
export const DANGER_DIM = "rgba(255,0,0,0.1)";

export const DEFAULT_RIDER_IMAGE = require("../../assets/images/rider.png");

export const PHASE_STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  pairing: { bg: ACCENT_DIM, fg: ACCENT },
  accepted: { bg: ACCENT_DIM, fg: ACCENT },
  started: { bg: ACCENT, fg: "#FFFFFF" },
  completed: { bg: SUCCESS_DIM, fg: SUCCESS },
  cancelled: { bg: DANGER_DIM, fg: DANGER },
  timeout: { bg: DANGER_DIM, fg: DANGER },
};

export const PHASE_LABEL: Record<string, string> = {
    pairing: "Finding Rider",
    accepted: "Rider Assigned",
    started: "In Transit",
    completed: "Delivered", // Added for completion
    cancelled: "Cancelled",
    timeout: "No Riders",
  };
// --- UTILS ---
export const formatName = (name: any) => {
  return name
    ?.toLowerCase()
    ?.split(/[- ]/)
    ?.map((part: any) => part?.charAt(0)?.toUpperCase() + part?.slice(1))
    ?.join(" ");
};

export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0,
    lat = 0,
    lng = 0;
  while (index < encoded.length) {
    let b,
      shift = 0,
      result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}

export async function fetchRoadRoute(
  origin: LatLng,
  destination: LatLng,
  label: string
): Promise<LatLng[] | null> {
  try {
    const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${origin.latitude},${origin.longitude}&destination=${destination.latitude},${destination.longitude}&mode=driving&key=${GOOGLE_DIRECTIONS_API_KEY}`;
    const res = await fetch(url);
    const json = await res.json();
    return json.status === "OK"
      ? decodePolyline(json.routes[0].overview_polyline.points)
      : null;
  } catch (error) {
    return null;
  }
}

// --- COMPONENTS ---

export const LIGHT_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#f7f7f8" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#9a9aa2" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }] },
  {
    featureType: "administrative",
    elementType: "geometry",
    stylers: [{ visibility: "off" }],
  },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#ffffff" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#e6e6ea" }],
  },
  {
    featureType: "road.arterial",
    elementType: "labels.text.fill",
    stylers: [{ color: "#b8b8c0" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#f1f1f3" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#e2e2e6" }],
  },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#dbe7f5" }],
  },
];

export const RadarPulse = ({ color }: { color: string }) => {
  const rings = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  useEffect(() => {
    const animations = rings.map((ring, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 700),
          Animated.timing(ring, {
            toValue: 1,
            duration: 1400,
            useNativeDriver: true,
          }),
        ])
      )
    );
    animations.forEach((a) => a.start());
    return () => animations.forEach((a) => a.stop());
  }, []);

  return (
    <View style={styles.radarWrap}>
      {rings.map((ring, i) => (
        <Animated.View
          key={i}
          style={[
            styles.radarRing,
            {
              borderColor: tbd(color),
              opacity: ring.interpolate({
                inputRange: [0, 1],
                outputRange: [0.6, 0],
              }),
              transform: [
                {
                  scale: ring.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.5, 1.6],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
      <View style={[styles.radarCore, { backgroundColor: tbg(color) }]}>
        <Ionicons name="search" size={22} color={tc("#FFF")} />
      </View>
    </View>
  );
};

export const PhaseStepper = ({ phase }: { phase: Phase }) => {
  const stepIndex =
    { pairing: 0, accepted: 1, started: 2, completed: 3 }[phase] ?? 0;
  const labels = ["Requested", "Assigned", "In Transit", "Delivered"];

  return (
    <View style={styles.stepperRow}>
      {labels.map((label, i) => (
        <View key={label} style={styles.stepperItem}>
          <View
            style={[
              styles.stepperDot,
              i <= stepIndex && { backgroundColor: tbg(ACCENT) },
            ]}
          >
            {i <= stepIndex && (
              <Ionicons name="checkmark" size={10} color={tc("#FFF")} />
            )}
          </View>
          {i < labels.length - 1 && (
            <View
              style={[
                styles.stepperLine,
                i < stepIndex && { backgroundColor: tbg(ACCENT) },
              ]}
            />
          )}
        </View>
      ))}
    </View>
  );
};

const styles = themedSheet({
  radarWrap: {
    width: 100,
    height: 100,
    justifyContent: "center",
    alignItems: "center",
  },
  radarRing: {
    position: "absolute",
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
  },
  radarCore: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
  },
  stepperRow: { flexDirection: "row", alignItems: "center" },
  stepperItem: { flexDirection: "row", alignItems: "center" },
  stepperDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#CCC",
    justifyContent: "center",
    alignItems: "center",
  },
  stepperLine: { width: 50, height: 2, backgroundColor: "#CCC" },
});
