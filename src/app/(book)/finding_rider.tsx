import { openExternal } from "@/services/security/safeParams";
import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { modalColors } from "@/theme/modals";
import { TrackingCode } from "@/components/ui/TrackingCode";
import { useTheme } from "@/contexts/ThemeContext";
import { DARK_MAP_STYLE } from "@/theme/mapStyles";
import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import { useInAppCallsEnabled } from "@/services/calls/inAppCallSettings";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  StyleSheet,
  View,
  Pressable,
  Platform,
  StatusBar,
  Dimensions,
  Animated,
  BackHandler,
  Image,
  Linking,
  Modal,
  ScrollView,
  RefreshControl,
  TextInput,
  KeyboardAvoidingView,
  Share,
  ActivityIndicator,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { ridesApi } from "@/services/api/rides.api";
import { BaseUrl } from "@/config/env";
import { useToast } from "@/contexts/ToastContext";
import { useAppDispatch } from "@/store/hooks";
import { useRouter, useLocalSearchParams, useFocusEffect, useNavigation } from "expo-router";
import { finish as endLiveActivity, syncFromRide } from "@/services/liveActivity";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { AppText } from "@/components/texts/AppText";
import { cancelRide, getRideById } from "@/store/slices/rides";
import { formatName } from "@/utils/route";
import { fetchDirectionsPolyline } from "@/services/maps/mapsApi";
import { GlassIconButton } from "@/components/ui/GlassBackButton";
import { SupportHubSheet } from "@/components/support/SupportHubSheet";
import { ParcelPhotosSheet } from "@/components/rides/ParcelPhotosSheet";
import { SupportComposeSheet } from "@/components/support/SupportComposeSheet";
import { reviewApi, supportApi, apiMessage, apiCode } from "@/services/api/support.api";
import { useSocket } from "@/contexts/SocketContext";
import { PeerProfileSheet } from "@/components/profile/PeerProfileSheet";
import { useCall } from "@/contexts/CallContext";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

// ---------------------------------------------------------------------------
// Design tokens
// ---------------------------------------------------------------------------

const INK = "#111111";
const ACCENT = "#FF0000";
const ACCENT_DIM = "rgba(255,0,0,0.031)";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const PAGE_BG = "#FFFFFF";

const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };
const SEARCH_TIMEOUT_SECONDS = 60 * 3;

const DEFAULT_RIDER_IMAGE = require("../../../assets/images/rider.png");

const CARD_BG = "#F4F4F4";
const CARD_SURFACE = "rgba(23,20,15,0.04)";
const CARD_SURFACE_STRONG = "rgba(23,20,15,0.07)";
const CARD_BORDER = "rgba(23,20,15,0.08)";
const CARD_TEXT = INK;
const CARD_MUTED = "rgba(23,20,15,0.5)";
const SUCCESS = "#16A34A";
const SUCCESS_DIM = "rgba(22,163,74,0.10)";
const DANGER = "#FF0000";
const DANGER_DIM = "rgba(255,0,0,0.1)";

// Black-and-white palette used exclusively inside the delivery-details card.
const MONO_INK = "#111111";
const MONO_GRAY_500 = "#666666";
const MONO_GRAY_100 = "#FFFFFF";
const MONO_GRAY_50 = "#FFFFFF";
const MONO_LINE = "#E5E5E5";

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Great",
  5: "Excellent",
};

const QUICK_TAGS = [
  "Fast delivery",
  "Polite rider",
  "Careful handling",
  "Great communication",
];

const REPORT_REASONS = [
  "Item damaged or missing",
  "Rider was late",
  "Wrong drop-off location",
  "Unprofessional conduct",
  "Overcharged or payment issue",
  "Other issue",
];

const PHASE_STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  pairing: { bg: ACCENT_DIM, fg: ACCENT },
  accepted: { bg: ACCENT_DIM, fg: ACCENT },
  started: { bg: ACCENT, fg: "#FFFFFF" },
  completed: { bg: SUCCESS_DIM, fg: SUCCESS },
  cancelled: { bg: DANGER_DIM, fg: DANGER },
  timeout: { bg: DANGER_DIM, fg: DANGER },
};

const PHASE_LABEL: Record<string, string> = {
  pairing: "Finding rider",
  accepted: "Rider assigned",
  started: "In transit",
  completed: "Delivered",
  cancelled: "Cancelled",
  timeout: "No riders",
};

const PHASE_DESCRIPTION: Record<string, string> = {
  pairing: "We're matching you with a nearby rider",
  accepted: "Your rider is heading to the pickup point",
  started: "Your rider has collected the items",
  completed: "Delivery completed successfully",
  cancelled: "This request was cancelled",
  timeout: "No nearby riders responded in time",
};

type LatLng = { latitude: number; longitude: number };

function decodePolyline(encoded: string): LatLng[] {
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
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}

async function fetchRoadRoute(
  origin: LatLng,
  destination: LatLng,
  label: string,
): Promise<LatLng[] | null> {
  try {
    // Through the Pickars server (it holds the Google key).
    const json = await fetchDirectionsPolyline(origin, destination);

    if (json.points) {
      return decodePolyline(json.points);
    }

    console.warn(
      `[fetchRoadRoute:${label}] Directions API returned "${json.status}", falling back to straight line`,
    );
    return null;
  } catch (error) {
    console.warn(
      `[fetchRoadRoute:${label}] Directions API failed, falling back to straight line:`,
      error,
    );
    return null;
  }
}

const LIGHT_MAP_STYLE = [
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

// "phase" (used only for rendering/labels/CTA lookup) is DERIVED from the
// five booleans below — it is never set directly. "timeout" is the one
// value that isn't a server flag at all; it's a purely local fallback for
// "still pairing after SEARCH_TIMEOUT_SECONDS".
type Phase =
  | "pairing"
  | "accepted"
  | "started"
  | "completed"
  | "cancelled"
  | "timeout";

type RiderInfo = {
  id?: string;
  driverName?: string;
  firstName?: string;
  lastName?: string;
  plateNumber?: string;
  imageUrl?: string;
  phoneNumber?: string;
  driverRating?: { rating?: number; numberOfReviews?: number };
  riderLocation?: { ridersLatitude?: number; ridersLongitude?: number };
};

// Mutually-exclusive boolean bundle. Every place that changes ride state —
// the initial REST fetch, every socket event, rejoin — produces exactly one
// of these and hands it to setRideFlags, which is the ONLY function allowed
// to touch isPairing/isAccepted/isStarted/isCompleted/isCancelled. That's
// what prevents the earlier bug where "started" could be left true after
// the ride had actually ended.
type RideFlags = {
  pairing: boolean;
  accepted: boolean;
  started: boolean;
  completed: boolean;
  cancelled: boolean;
};

// Resolver — priority is fixed and explicit: cancelled > completed > started
// > accepted > pairing. A completed ride ALWAYS also has
// startRide.isStarted === true, so cancelled/completed must be checked
// before started, or a finished ride permanently reads as "in transit" —
// this was the original bug.
//
// IMPORTANT: this function must always be called with the actual Mongo ride
// document (the object that has nested `cancelRide.isCancelled`,
// `endRide.isEnded`, `startRide.isStarted` etc.) — never with the flat
// socket envelope that wraps it (`{ ride, rider, startRide: true, ... }`).
// The envelope's top-level `startRide`/`endRide`/`cancelRide` keys are
// plain booleans on some events, so reading `.isEnded` / `.isCancelled`
// off of them silently resolves to `undefined` and every flag stays false.
function resolveFlagsFromRideDoc(ride: any): RideFlags {
  const cancelled = !!ride?.cancelRide?.isCancelled;
  const completed = !cancelled && ride?.endRide?.isEnded;
  const started =
    !cancelled &&
    ride?.endRide?.isEnded === false &&
    !!(
      ride?.startRide?.isStarted ||
      ride?.status === "started" ||
      ride?.status === "in_progress"
    );
  const accepted =
    !cancelled &&
    ride?.endRide?.isEnded === false &&
    !started &&
    !!ride?.acceptRide;
  const pairing =
    !cancelled && ride?.endRide?.isEnded === false && !started && !accepted;
  return { cancelled, completed, started, accepted, pairing };
}

// ---------------------------------------------------------------------------
// Bottom sheet modal — replaces every Alert.alert on this screen
// ---------------------------------------------------------------------------
type SheetAction = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "destructive";
};

type SheetConfig = {
  title: string;
  message: string;
  actions: SheetAction[];
};

const BottomSheetModal = ({
  visible,
  config,
  onClose,
}: {
  visible: boolean;
  config: SheetConfig | null;
  onClose: () => void;
}) => {
  const slideAnim = useRef(new Animated.Value(0)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const { isDark: sheetDark } = useTheme();
  const sheetSurface = modalColors(sheetDark).surface;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 65,
          friction: 11,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, slideAnim, backdropAnim]);

  if (!config) return null;

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [320, 0],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={sheetStyles.root}>
        <BlurBackdrop opacity={backdropAnim} onPress={onClose} />

        <Animated.View
          style={[
            sheetStyles.sheet,
            { backgroundColor: sheetSurface, transform: [{ translateY }] },
          ]}
        >
          <View style={sheetStyles.handle} />

          <ScrollView style={sheetStyles.body} bounces={false} showsVerticalScrollIndicator={false}>
          <AppText
            size={18}
            weight="bold"
            color={tc(CARD_TEXT)}
            style={{ marginTop: 24, textAlign: "center" }}
          >
            {config.title}
          </AppText>

          <AppText
            size={14}
            color={tc(CARD_MUTED)}
            style={{
              marginTop: 10,
              textAlign: "center",
              lineHeight: 20,
              paddingHorizontal: 8,
            }}
          >
            {config.message}
          </AppText>
          </ScrollView>

          <View style={sheetStyles.actions}>
            {config.actions.map((action, i) => {
              const isPrimary = action.variant === "primary";
              const isDestructive = action.variant === "destructive";
              const isSecondary = !isPrimary && !isDestructive;

              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    onClose();
                    // Defer so the sheet closes before the action runs
                    setTimeout(() => action.onPress(), 50);
                  }}
                  style={[
                    sheetStyles.btn,
                    isPrimary && sheetStyles.btnPrimary,
                    isDestructive && sheetStyles.btnDestructive,
                    isSecondary && sheetStyles.btnSecondary,
                    i > 0 && { marginTop: 10, marginBottom: 48 },
                  ]}
                >
                  <AppText
                    size={15}
                    weight="bold"
                    color={tc(
                      isPrimary || isDestructive ? "#FFFFFF" : CARD_TEXT,
                    )}
                  >
                    {action.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const sheetStyles = themedSheet({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000",
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    // Never taller than 85% of the screen; bodies scroll, actions stay visible.
    maxHeight: SCREEN_HEIGHT * 0.85,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 40 : 28,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: CARD_BORDER,
    alignSelf: "center",
    marginBottom: 8,
  },
  body: { flexGrow: 0, flexShrink: 1 },
  actions: {
    marginTop: 24,
  },
  btn: {
    height: 52,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    alignItems: "center",
  },
  btnPrimary: {
    backgroundColor: INK,
  },
  btnDestructive: {
    backgroundColor: ACCENT,
  },
  btnSecondary: {
    backgroundColor: CARD_SURFACE,
    borderWidth: 1,
    borderColor: CARD_BORDER,
  },
});

// ---------------------------------------------------------------------------
// Shimmer skeleton — used while the initial ride fetch is in flight
// ---------------------------------------------------------------------------
const ShimmerBlock = ({
  width,
  height,
  borderRadius = 8,
  style,
}: {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: any;
}) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const [measuredWidth, setMeasuredWidth] = useState(
    typeof width === "number" ? width : 200,
  );

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1100,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [shimmerAnim]);

  const translateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-measuredWidth, measuredWidth],
  });

  return (
    <View
      onLayout={(e) => setMeasuredWidth(e.nativeEvent.layout.width)}
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: tbg(MONO_GRAY_100),
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}
      >
        <LinearGradient
          colors={["transparent", "rgba(255,255,255,0.75)", "transparent"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
};

const ReceiptCardSkeleton = () => (
  <View>
    <View style={styles.cardHeaderRow}>
      <View>
        <ShimmerBlock width={70} height={13} borderRadius={4} />
        <ShimmerBlock
          width={120}
          height={30}
          borderRadius={6}
          style={{ marginTop: 8 }}
        />
      </View>
      <ShimmerBlock width={110} height={26} borderRadius={RADIUS.pill} />
    </View>

    <ShimmerBlock
      width={"70%"}
      height={13}
      borderRadius={4}
      style={{ marginTop: 14 }}
    />

    <View style={[styles.railRow, { marginTop: 22, marginBottom: 6 }]}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={styles.railItem}>
          <ShimmerBlock width={22} height={22} borderRadius={11} />
          <ShimmerBlock
            width={48}
            height={9}
            borderRadius={3}
            style={{ marginTop: 10 }}
          />
        </View>
      ))}
    </View>

    <View style={styles.centerBlock}>
      <ShimmerBlock width={90} height={90} borderRadius={45} />
      <ShimmerBlock
        width={180}
        height={16}
        borderRadius={5}
        style={{ marginTop: 18 }}
      />
      <ShimmerBlock
        width={220}
        height={12}
        borderRadius={4}
        style={{ marginTop: 8 }}
      />
    </View>

    <View style={monoReceipt.summaryContainer}>
      <View style={monoReceipt.receiptHeader}>
        <ShimmerBlock width={130} height={13} borderRadius={4} />
        <ShimmerBlock width={22} height={22} borderRadius={11} />
      </View>
      <View style={monoReceipt.dashedRule} />
      <View style={monoReceipt.addressRow}>
        <ShimmerBlock width={32} height={32} borderRadius={16} />
        <View style={{ flex: 1 }}>
          <ShimmerBlock width={60} height={10} borderRadius={3} />
          <ShimmerBlock
            width={"90%"}
            height={14}
            borderRadius={4}
            style={{ marginTop: 6 }}
          />
        </View>
      </View>
      <View style={monoReceipt.addressRow}>
        <ShimmerBlock width={32} height={32} borderRadius={16} />
        <View style={{ flex: 1 }}>
          <ShimmerBlock width={70} height={10} borderRadius={3} />
          <ShimmerBlock
            width={"85%"}
            height={14}
            borderRadius={4}
            style={{ marginTop: 6 }}
          />
        </View>
      </View>
    </View>
  </View>
);

const RadarPulse = ({ color }: { color: string }) => {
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
        ]),
      ),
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

const PHASE_STEPS = ["Requested", "Assigned", "In transit", "Delivered"] as const;

/** Progress rail: done = filled check, current = accent ring + label, upcoming = muted. */
const PhaseRail = ({ phase }: { phase: Phase }) => {
  const { isDark } = useTheme();
  const stepIndex =
    phase === "accepted" ? 1 : phase === "started" ? 2 : phase === "completed" ? 3 : 0;
  const allDone = phase === "completed";

  const doneFill = isDark ? "#F5F5F5" : INK;
  const doneMark = isDark ? INK : "#FFFFFF";
  const track = isDark ? "rgba(255,255,255,0.14)" : "rgba(17,17,17,0.10)";
  const upcomingBorder = isDark ? "rgba(255,255,255,0.28)" : "rgba(17,17,17,0.22)";
  const nodeBg = isDark ? "#1C1C1E" : "#FFFFFF";
  const labelDone = isDark ? "rgba(255,255,255,0.78)" : "rgba(17,17,17,0.72)";
  const labelUpcoming = isDark ? "rgba(255,255,255,0.42)" : "rgba(17,17,17,0.40)";
  const labelActive = isDark ? "#FFFFFF" : INK;
  const pct = (stepIndex / (PHASE_STEPS.length - 1)) * 100;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Delivery progress: ${PHASE_STEPS[stepIndex]}, step ${stepIndex + 1} of ${PHASE_STEPS.length}`}
      style={styles.railWrap}
    >
      {/* track runs node-centre to node-centre */}
      <View style={styles.railTrackBox} pointerEvents="none">
        <View style={[styles.railTrack, { backgroundColor: track }]} />
        <View
          style={[
            styles.railTrack,
            { width: `${pct}%`, backgroundColor: allDone ? doneFill : ACCENT },
          ]}
        />
      </View>
      <View style={styles.railRow}>
        {PHASE_STEPS.map((label, i) => {
          const done = i < stepIndex || allDone;
          const active = i === stepIndex && !allDone;
          return (
            <View key={label} style={styles.railItem}>
              <View
                style={[
                  styles.railNode,
                  { backgroundColor: nodeBg, borderColor: upcomingBorder },
                  done && { backgroundColor: doneFill, borderColor: doneFill },
                  active && styles.railNodeActive,
                ]}
              >
                {done ? (
                  <Ionicons name="checkmark" size={13} color={doneMark} />
                ) : active ? (
                  <View style={styles.railActiveCore} />
                ) : null}
              </View>
              <AppText
                size={11}
                weight={active ? "bold" : done ? "medium" : "regular"}
                color={active ? labelActive : done ? labelDone : labelUpcoming}
                numberOfLines={1}
                style={{ marginTop: 8, textAlign: "center" }}
              >
                {label}
              </AppText>
              {active && (
                <View style={[styles.railNow, { backgroundColor: isDark ? "rgba(255,59,48,0.18)" : "rgba(255,0,0,0.08)" }]}>
                  <AppText size={9} weight="bold" color={ACCENT} style={{ letterSpacing: 0.6 }}>
                    NOW
                  </AppText>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
};

export default function FindingRider() {
  const { isDark, theme } = useTheme(); // re-render on theme change
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { startCall, canStartCall } = useCall();
  const inAppCallsEnabled = useInAppCallsEnabled();
  const params = useLocalSearchParams();
  const rideId = params.ride_id as string;
  const [showRiderProfile, setShowRiderProfile] = useState(false);
  const useSocketHere = params?.useSocketHere;
  const { socket } = useSocket();
  const shouldConnectSocket = useSocketHere === "YES";

  // ---------- Back navigation ----------
  // Arrived from the booking flow (delivery_locations → choose_an_option →
  // here)? Then Back goes straight Home — never back into Choose Option or
  // Delivery Locations. From anywhere else (Ride History, a notification…)
  // Back is normal, falling back to Home when there's nothing behind.
  const navigation = useNavigation();
  const fromBooking = useMemo(() => {
    if (params?.from === "booking") return true;
    const routes: { name: string }[] = (navigation as any)?.getState?.()?.routes ?? [];
    return routes.some((r) => /(^|\/)(choose_an_option|delivery_locations)$/.test(String(r.name)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const goBack = useCallback(() => {
    if (fromBooking) {
      const routes: { name: string }[] = (navigation as any)?.getState?.()?.routes ?? [];
      if (routes.some((r) => /(^|\/)home$/.test(String(r.name)))) {
        router.dismissTo("/(tabs)/home"); // pop back to the Home already in the stack
      } else {
        if (router.canDismiss()) router.dismissAll();
        router.replace("/(tabs)/home");
      }
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  }, [fromBooking, navigation, router]);

  // Android hardware back follows the same rule while this screen is focused.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        goBack();
        return true;
      });
      return () => sub.remove();
    }, [goBack]),
  );
  // iOS swipe-back would step into Choose Option: turn it off for booking-flow arrivals.
  useEffect(() => {
    if (fromBooking) (navigation as any)?.setOptions?.({ gestureEnabled: false });
  }, [fromBooking, navigation]);

  console.warn(shouldConnectSocket, "useSocketHereuseSocketHere");
  // Always the raw ride document — never the socket envelope. This is what
  // pickup/dropoff/map/pay rendering reads from.
  const [rideDetails, setRideDetails] = useState<any>(null);

  // True until the very first getRideById fetch resolves (or fails). Drives
  // the shimmer skeleton so we never flash a fake "Finding you a rider"
  // state before we actually know the ride's real status.
  const [initialLoading, setInitialLoading] = useState<boolean>(true);

  // True while a manual refresh (pull-to-refresh or the refresh icon) is
  // in flight. Kept separate from initialLoading so a manual refresh never
  // yanks the skeleton back over content that's already on screen.
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // ---- Bottom sheet modal (replaces every Alert.alert) ----
  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetConfig, setSheetConfig] = useState<SheetConfig | null>(null);

  const showSheet = useCallback((config: SheetConfig) => {
    setSheetConfig(config);
    setSheetVisible(true);
  }, []);

  const hideSheet = useCallback(() => {
    setSheetVisible(false);
  }, []);

  // ---- Support (header button): Support hub or a report for this ride ----
  const [supportHubOpen, setSupportHubOpen] = useState(false);
  const [reportComposeOpen, setReportComposeOpen] = useState(false);

  // ---- Post-ride Rating & Report state (built-in, no external wrapper) ----
  const [rateOpen, setRateOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [submittingRate, setSubmittingRate] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(
    REPORT_REASONS[0],
  );
  const [reportDetails, setReportDetails] = useState("");
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [submittingReport, setSubmittingReport] = useState(false);

  const rateSlide = useRef(new Animated.Value(0)).current;
  const rateBackdrop = useRef(new Animated.Value(0)).current;
  const reportSlide = useRef(new Animated.Value(0)).current;
  const reportBackdrop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(rateBackdrop, {
        toValue: rateOpen ? 1 : 0,
        duration: rateOpen ? 220 : 180,
        useNativeDriver: true,
      }),
      rateOpen
        ? Animated.spring(rateSlide, {
            toValue: 1,
            useNativeDriver: true,
            tension: 65,
            friction: 11,
          })
        : Animated.timing(rateSlide, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }),
    ]).start();
  }, [rateOpen, rateBackdrop, rateSlide]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(reportBackdrop, {
        toValue: reportOpen ? 1 : 0,
        duration: reportOpen ? 220 : 180,
        useNativeDriver: true,
      }),
      reportOpen
        ? Animated.spring(reportSlide, {
            toValue: 1,
            useNativeDriver: true,
            tension: 65,
            friction: 11,
          })
        : Animated.timing(reportSlide, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }),
    ]).start();
  }, [reportOpen, reportBackdrop, reportSlide]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  // ---- The five explicit, mutually-exclusive state booleans ----
  const [isPairing, setIsPairing] = useState<boolean>(true);
  const [isAccepted, setIsAccepted] = useState<boolean>(false);
  const [isStarted, setIsStarted] = useState<boolean>(false);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const [isCancelled, setIsCancelled] = useState<boolean>(false);

  // One rating per ride: show "Rider rated" if this customer already rated it.
  useEffect(() => {
    if (!rideId || !isCompleted) return;
    reviewApi
      .get(rideId)
      .then((r) => {
        if (r?.mine) {
          setRating(r.mine.rating);
          setRatingSubmitted(true);
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideId, isCompleted]);


  // Local-only: true once the pairing countdown has run out with no
  // acceptance yet. Reset to false the moment we retry or leave pairing.
  const [timedOut, setTimedOut] = useState<boolean>(false);

  // The rider shown in the UI. Only ever set from a payload where
  // accepted/started/completed is true — i.e. the rider who actually took
  // the job — never the random "closest rider" used to animate pairing.
  const [acceptedRider, setAcceptedRider] = useState<RiderInfo | null>(null);

  // Nearby-rider count for the pairing copy (from rejoin_ride's
  // closestRiders list). Never used to display a face.
  const [nearbyCount, setNearbyCount] = useState<number>(0);

  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [routeSegments, setRouteSegments] = useState<Record<string, LatLng[]>>(
    {},
  );

  // No fade on phase change — prevents the blink/flash after data loads.
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // True after the first successful (or failed) load. Returning from
  // messages / payment / etc. must NEVER re-show the shimmer skeleton.
  const hasLoadedOnceRef = useRef(false);

  // Spins the refresh icon while a manual refresh is in flight.
  const spinAnim = useRef(new Animated.Value(0)).current;

  // THE single place allowed to write to the five booleans. Always sets
  // all five together (never a partial patch) so they can never briefly
  // disagree with each other, and resets the local "timedOut" flag
  // whenever we're told we're pairing again (e.g. Search Again).

  const setRideFlags = useCallback((flags: RideFlags) => {
    setIsCancelled(flags.cancelled);
    setIsCompleted(flags.completed);
    setIsStarted(flags.started);
    setIsAccepted(flags.accepted);
    setIsPairing(flags.pairing);
    if (flags.pairing) setTimedOut(false);
  }, []);

  const customer = rideDetails?.customer || {};
  const totalAmount =
    rideDetails?.totalPrice ?? rideDetails?.discountedPrice ?? 0;
  const isPaid = !!rideDetails?.paid?.isPaid || !!rideDetails?.payment?.isPaid;

  // phase is purely DERIVED — nothing ever assigns to it directly. Same
  // priority as the resolver above, with "timeout" slotted in as a local
  // fallback only when every server-driven boolean is still false.

  const phase: Phase = useMemo(() => {
    if (isCancelled) return "cancelled";
    if (isCompleted) return "completed";
    if (isStarted) return "started";
    if (isAccepted) return "accepted";
    if (timedOut) return "timeout";
    return "pairing";
  }, [isCancelled, isCompleted, isStarted, isAccepted, timedOut]);

  // Spin loop for the refresh icon — only runs while refreshing is true.
  useEffect(() => {
    if (refreshing) {
      const loop = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 700,
          easing: undefined,
          useNativeDriver: true,
        }),
      );
      loop.start();
      return () => loop.stop();
    }
    spinAnim.setValue(0);
  }, [refreshing, spinAnim]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const pickupData = rideDetails?.pickup || {};
  const pickup: LatLng = {
    latitude: pickupData.pickupLatitude || 4.8075622,
    longitude: pickupData.pickupLongitude || 7.0037573,
  };

  const dropoffs = rideDetails?.deliveryDropoff || [];
  // Several pickups → one drop-off (deliveryMode "multi_pickup"); `pickup` mirrors pickups[0].
  const pickupList: any[] =
    Array.isArray(rideDetails?.pickups) && rideDetails.pickups.length ? rideDetails.pickups : [pickupData];
  const isMultiPickup = rideDetails?.deliveryMode === "multi_pickup" && pickupList.length > 1;

  const riderSource: RiderInfo | null =
    acceptedRider ?? rideDetails?.rider ?? null;

  const riderLoc: LatLng | null = riderSource?.riderLocation?.ridersLatitude
    ? {
        latitude: riderSource.riderLocation.ridersLatitude!,
        longitude: riderSource.riderLocation.ridersLongitude!,
      }
    : null;

  const riderImageSource =
    riderSource?.imageUrl && riderSource.imageUrl.length > 0
      ? { uri: riderSource.imageUrl }
      : DEFAULT_RIDER_IMAGE;

  const riderDisplayName =
    riderSource?.driverName ||
    `${formatName(riderSource?.firstName ?? "Your")} ${formatName(
      riderSource?.lastName ?? "rider",
    )}`;

  // ---- Shared fetch — used by the initial focus-effect load, pull-to-
  // refresh, AND the manual refresh icon. Sets rideDetails, seeds the
  // accepted rider if one is already attached, and resolves the five
  // booleans straight from the ride document via resolveFlagsFromRideDoc.
  // `silent` is used for manual refreshes / re-focus so we don't yank
  // the skeleton back over content that's already on screen.
  //
  // FIX: set initialLoading = true immediately (no setTimeout delay).
  // The previous 300 ms delay caused a blank → skeleton → data blink.
  const fetchRideData = useCallback(
    ({ silent = false }: { silent?: boolean } = {}) => {
      if (!rideId) return Promise.resolve();

      if (!silent) {
        setInitialLoading(true);
      }

      return dispatch(getRideById(rideId) as any)
        .then((response: any) => {
          const ride = response?.payload;
          if (!ride) return;

          setRideDetails(ride);
          if (ride.rider) setAcceptedRider(ride.rider);

          const flags = resolveFlagsFromRideDoc(ride);
          setRideFlags(flags);
        })
        .catch((error: any) =>
          console.error("[FindingRider] Error fetching ride:", error),
        )
        .finally(() => {
          hasLoadedOnceRef.current = true;
          if (!silent) setInitialLoading(false);
        });
    },
    [rideId, setRideFlags, dispatch],
  );

  // ---- Initial REST fetch — runs on focus ----
  // First focus: show skeleton. Every later focus (e.g. returning from
  // the message screen) does a silent refresh so the shimmer never
  // reappears over already-loaded content.
  useFocusEffect(
    useCallback(() => {
      const silent = hasLoadedOnceRef.current;
      fetchRideData({ silent });
      return () => {
        // Cleanup logic (if any) goes here
      };
    }, [fetchRideData]),
  );

  // ---- Manual refresh — used by both pull-to-refresh and the refresh icon ----
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchRideData({ silent: true });
      if (socket && rideId) socket.emit("joinRide", rideId);
    } finally {
      setRefreshing(false);
    }
  }, [fetchRideData, socket, rideId]);

  // Searching countdown — only ticks while pairing, freezes/clears the
  // instant we leave that phase so it can't fire a stray timeout after a
  // rider has actually accepted.
  useEffect(() => {
    if (phase !== "pairing") {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setSecondsElapsed((prev) => {
        const next = prev + 1;
        if (next >= SEARCH_TIMEOUT_SECONDS) {
          setTimedOut(true);
        }
        return next;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase]);

  // ---- Socket wiring — direct from the emitted "rideBooked" event ----
  useEffect(() => {
    if (!socket || !rideId || rideDetails?.isAccepted) return;

    socket.emit("joinRide", rideId);

    const onJoinedRide = (data: any) => {
      if (data?.error) console.log("[FindingRider] joinedRide error:", data);
    };

    const onRideBooked = (data: any) => {
      if (data?.ride) setRideDetails(data.ride);

      const flags = resolveFlagsFromRideDoc(data?.ride);
      if ((flags.accepted || flags.started || flags.completed) && data?.rider) {
        setAcceptedRider(data.rider);
      }
      if (flags.cancelled) {
        setAcceptedRider(null);
      }

      if (Array.isArray(data?.closestRiders)) {
        setNearbyCount(data.closestRiders.length);
      }

      setRideFlags(flags);
      hasLoadedOnceRef.current = true;
      setInitialLoading(false);
    };

    const onCancelDenied = (data: any) => {
      showSheet({
        title: "Can't cancel",
        message:
          data?.message ||
          "This ride has already been accepted and can no longer be cancelled from here.",
        actions: [
          {
            label: "Got it",
            variant: "primary",
            onPress: () => {},
          },
        ],
      });
    };

    socket.on("joinedRide", onJoinedRide);
    socket.on("rideBooked", onRideBooked);
    socket.on("cancelRideDenied", onCancelDenied);

    return () => {
      socket.off("joinedRide", onJoinedRide);
      socket.off("rideBooked", onRideBooked);
      socket.off("cancelRideDenied", onCancelDenied);
    };
  }, [socket, rideId, setRideFlags, showSheet]);

  // ---- Live ETA from the server (rideEta) ----------------------------
  // The server owns the rider's position, so it is the only place that can
  // work out "8 minutes to the pickup" and the two proximity stages
  // (at_pickup / arriving). It emits into this ride's room on every rider
  // location update; we keep the latest here and feed it to both the Live
  // Activity and the on-screen ETA, so the card and the screen can never
  // disagree.
  const [liveEta, setLiveEta] = useState<{
    etaMinutes: number | null;
    stage: string | null;
    target: "pickup" | "dropoff" | null;
  }>({ etaMinutes: null, stage: null, target: null });

  useEffect(() => {
    if (!socket || !rideId) return;
    const onEta = (p: any) => {
      if (!p || String(p.rideId) !== String(rideId)) return;
      const minutes = Number(p.etaMinutes);
      setLiveEta({
        etaMinutes: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : null,
        stage: typeof p.stage === "string" ? p.stage : null,
        target: p.target === "pickup" || p.target === "dropoff" ? p.target : null,
      });
    };
    socket.on("rideEta", onEta);
    return () => {
      socket.off("rideEta", onEta);
    };
  }, [socket, rideId]);

  // A finished ride has no ETA; clear it so no stale "4 min" lingers.
  useEffect(() => {
    if (phase === "completed" || phase === "cancelled") {
      setLiveEta({ etaMinutes: null, stage: null, target: null });
    }
  }, [phase]);

  const etaOverride =
    liveEta.stage === "at_pickup" || liveEta.stage === "arriving" ? liveEta.stage : null;

  /** One short line for the rider card: proximity first, else the ETA. */
  const etaStatusLine = useMemo(() => {
    if (liveEta.stage === "at_pickup") return "At your pickup now";
    if (liveEta.stage === "arriving") return "Arriving at the drop-off";
    if (!liveEta.etaMinutes) return null;
    const where = liveEta.target === "dropoff" ? "to drop-off" : "to pickup";
    return `${liveEta.etaMinutes} min ${where}`;
  }, [liveEta]);

  // ---- iOS Live Activity: keep the Lock Screen / Dynamic Island card in
  // step with this screen ------------------------------------------------
  // Every source of truth on this screen funnels into rideDetails + the
  // derived phase, so one effect covers the REST fetch, every socket event,
  // pull-to-refresh and the local search timeout. The service drops identical
  // content, so re-renders cost nothing.
  //
  // The searching counter is bucketed to 15 s on purpose: iOS budgets Live
  // Activity updates, and a per-second countdown would spend that budget
  // before a rider ever accepts. (The ETA, once a rider is assigned, keeps
  // ticking in the widget itself from `etaAt` — no updates needed at all.)
  const searchBucket = Math.floor(secondsElapsed / 15) * 15;
  useEffect(() => {
    if (Platform.OS !== "ios" || !rideDetails?._id) return;
    syncFromRide(rideDetails, {
      searchSeconds: phase === "pairing" ? searchBucket : null,
      ridersNearby: nearbyCount || null,
      etaMinutes: liveEta.etaMinutes,
      stageOverride: etaOverride,
      timedOut,
    }).catch(() => undefined);
  }, [rideDetails, phase, searchBucket, nearbyCount, timedOut, liveEta.etaMinutes, etaOverride]);

  // ---- Parcel photos the rider takes at pickup (live, up to 5) ----
  const [photoViewer, setPhotoViewer] = useState<number | null>(null);
  const [photosSheet, setPhotosSheet] = useState(false);

  // Paid from the web tracking page / another device → refresh the ride (shows Paid).
  useEffect(() => {
    if (!socket || !rideId) return;
    const onPaid = (p: { rideId?: string }) => {
      if (p?.rideId && String(p.rideId) !== String(rideId)) return;
      fetchRideData({ silent: true });
    };
    socket.on("ridePaid", onPaid);
    return () => {
      socket.off("ridePaid", onPaid);
    };
  }, [socket, rideId, fetchRideData]);

  // ---------- Delivery PIN (sender only) + shareable live tracking ----------
  const toast = useToast();
  const pinRequired = !!rideDetails?.deliveryPin?.required;
  const [pinInfo, setPinInfo] = useState<{ code: string | null; verified: boolean; bypassed?: boolean } | null>(null);
  const [pinError, setPinError] = useState(false);
  const [sharingLink, setSharingLink] = useState(false);
  useEffect(() => {
    if (!rideId || !pinRequired) return;
    let alive = true;
    ridesApi
      .deliveryPin(rideId)
      .then((p) => alive && (setPinInfo(p), setPinError(false)))
      .catch(() => alive && setPinError(true));
    return () => {
      alive = false;
    };
  }, [rideId, pinRequired, isCompleted]);

  const copyPin = async () => {
    if (!pinInfo?.code) return;
    try {
      await Clipboard.setStringAsync(pinInfo.code);
      toast.addToast("Keep it secret — share it only when the package is handed over.", "success", "PIN copied");
    } catch {
      toast.addToast("Couldn't copy the PIN.", "error", "Copy failed");
    }
  };
  const sharePin = async () => {
    if (!pinInfo?.code) return;
    try {
      await Share.share({
        message: `Your Pickars Delivery PIN is ${pinInfo.code}. Keep it secret — only tell it to the Pickars rider after the package is safely in your hands, never before.`,
      });
    } catch {
      /* user dismissed */
    }
  };
  const shareTracking = async () => {
    if (!rideId || sharingLink) return;
    setSharingLink(true);
    try {
      const { url } = await ridesApi.trackingLink(rideId);
      // Dev builds talk to your local server: its link only opens on pickars.com if that
      // server uses the SAME database as the API the website reads (NEXT_PUBLIC_API_URL).
      if (__DEV__ && !/pickars\.dev/i.test(BaseUrl)) {
        console.warn(`[track] Link created on ${BaseUrl} — it opens on the website only if this server shares the production database.`);
      }
      await Share.share(
        Platform.OS === "ios"
          ? { message: "Track my Pickars delivery live:", url }
          : { message: `Track my Pickars delivery live: ${url}` },
      );
    } catch (e: any) {
      if (e?.response || e?.message === "Network Error") {
        toast.addToast(apiMessage(e, "Couldn't create a tracking link. Try again."), "error", "Share failed");
      }
    } finally {
      setSharingLink(false);
    }
  };
  useEffect(() => {
    if (!socket || !rideId) return;
    const onPhotos = (data: any) => {
      if (!data || String(data.rideId) !== String(rideId) || !Array.isArray(data.pickupPhotos)) return;
      setRideDetails((prev: any) =>
        prev ? { ...prev, pickupPhotos: data.pickupPhotos, pickupPhoto: data.pickupPhotos[0] ?? null } : prev,
      );
    };
    socket.on("pickupPhotosUpdated", onPhotos);
    return () => {
      socket.off("pickupPhotosUpdated", onPhotos);
    };
  }, [socket, rideId]);

  // ---- Real road-following routes (along the streets, via the Pickars server) ----
  // Delivery legs chained in visiting order: pickup 1 → pickup 2 … → drop-off 1 → drop-off 2 …
  // (one leg per pair, so multi-pickup and multi-drop-off both follow the real route).
  // The rider's own leg goes to the first pickup until the ride starts, then to the
  // first drop-off; it's refetched only when the rider moves ~100 m (not every GPS tick).
  const validLL = (lat: any, lng: any) =>
    Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && !(Number(lat) === 0 && Number(lng) === 0);
  const stopPoints: LatLng[] = useMemo(
    () => [
      ...pickupList
        .filter((p: any) => validLL(p?.pickupLatitude, p?.pickupLongitude))
        .map((p: any) => ({ latitude: Number(p.pickupLatitude), longitude: Number(p.pickupLongitude) })),
      ...dropoffs
        .filter((d: any) => validLL(d?.deliveryLatitude, d?.deliveryLongitude))
        .map((d: any) => ({ latitude: Number(d.deliveryLatitude), longitude: Number(d.deliveryLongitude) })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(pickupList.map((p: any) => [p?.pickupLatitude, p?.pickupLongitude])), JSON.stringify(dropoffs.map((d: any) => [d?.deliveryLatitude, d?.deliveryLongitude]))],
  );
  const stopsKey = stopPoints.map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`).join("|");
  const firstPickupCount = pickupList.filter((p: any) => validLL(p?.pickupLatitude, p?.pickupLongitude)).length;
  const riderTarget: LatLng | null = isStarted ? stopPoints[firstPickupCount] ?? null : stopPoints[0] ?? null;
  const showRiderLeg = !!riderLoc && !!riderTarget && !isCompleted && !isCancelled && (isAccepted || isStarted);
  const riderLegKey = showRiderLeg
    ? `${riderLoc!.latitude.toFixed(3)},${riderLoc!.longitude.toFixed(3)}>${riderTarget!.latitude.toFixed(5)},${riderTarget!.longitude.toFixed(5)}`
    : "";

  const [legSegments, setLegSegments] = useState<Record<string, LatLng[]>>({});
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries: [string, LatLng[]][] = [];
      for (let i = 0; i < stopPoints.length - 1; i++) {
        const a = stopPoints[i];
        const b = stopPoints[i + 1];
        const road = await fetchRoadRoute(a, b, `leg-${i}`);
        entries.push([`leg-${i}`, road ?? [a, b]]);
      }
      if (!cancelled) setLegSegments(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey]);

  useEffect(() => {
    if (!riderLegKey) {
      setRouteSegments({});
      return;
    }
    let cancelled = false;
    const from = riderLoc!;
    const to = riderTarget!;
    (async () => {
      const road = await fetchRoadRoute(from, to, "rider");
      if (!cancelled) setRouteSegments({ "rider-leg": road ?? [from, to] });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riderLegKey]);

  const secondsLeft = Math.max(SEARCH_TIMEOUT_SECONDS - secondsElapsed, 0);
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  // ---- Contact helpers ----
  const callNumber = (phoneNumber: string | undefined, who: string) => {
    if (!phoneNumber) {
      showSheet({
        title: "No phone number",
        message: `${who}'s phone number isn't available yet.`,
        actions: [
          {
            label: "Got it",
            variant: "primary",
            onPress: () => {},
          },
        ],
      });
      return;
    }
    openExternal(`tel:${phoneNumber}`)
      .then((ok) => {
        if (!ok) throw new Error("invalid phone");
      })
      .catch((error) =>
        console.error(
          `[FindingRider] failed to open dialer for ${who}:`,
          error,
        ),
      );
  };

  const handleMessageRider = () => {
    if (!rideId) return;
    router.push({
      pathname: "/(book)/messages",
      params: {
        rideId,
        riderId: riderSource?.id ?? "",
        plateNumber: riderSource?.plateNumber ?? "",
        driverName: riderSource?.driverName ?? riderDisplayName,
        imageUrl: riderSource?.imageUrl ?? "",
        phoneNumber: riderSource?.phoneNumber ?? "",
      },
    });
  };

  const callInApp = () => {
    if (!rideId || !canStartCall) return;
    startCall({
      rideId,
      peerName: riderDisplayName,
      peerAvatar: riderSource?.imageUrl || null,
      peerPhone: riderSource?.phoneNumber ?? null,
      onMessage: handleMessageRider,
    });
  };

  const handleCallRider = () =>
    !inAppCallsEnabled
      ? callNumber(riderSource?.phoneNumber, "Rider")
      : showSheet({
          title: `Call ${riderDisplayName}`,
          message:
            "In-app calls are free over data. Phone calls use your airtime.",
          actions: [
            { label: "Call in app", variant: "primary", onPress: callInApp },
            {
              label: "Call phone number",
              variant: "secondary",
              onPress: () => callNumber(riderSource?.phoneNumber, "Rider"),
            },
          ],
        });

  const handlePay = () => {
    if (!rideId) {
      showSheet({
        title: "Error",
        message: "Ride ID is missing",
        actions: [
          {
            label: "Got it",
            variant: "primary",
            onPress: () => {},
          },
        ],
      });
      return;
    }

    router.push({
      pathname: "/(book)/payments",
      params: {
        rideRouteID: rideId,
        totalPriceFetchedFromAsyncStorage: totalAmount.toString(),
        email: customer?.email || "",
        rideId: rideId,
        totalPrice: totalAmount.toString(),
        customerName: customer?.name || customer?.fullName || "",
        riderName: riderDisplayName,
      },
    });
  };

  const performCancel = useCallback(() => {
    if (!isPairing) {
      showSheet({
        title: "Can't cancel",
        message:
          "This ride has already been accepted by a rider and can no longer be cancelled.",
        actions: [
          {
            label: "Got it",
            variant: "primary",
            onPress: () => {},
          },
        ],
      });
      return;
    }

    if (socket && rideId) {
      socket.emit("cancelRide", { rideId });
    }

    dispatch(cancelRide(rideId) as any)
      .then((response: any) => {
        if (response?.payload?.success === true) {
          // Take the Live Activity down here too: the server's "cancelled"
          // broadcast can arrive after this screen is gone, and a card left
          // on the Lock Screen would keep saying "Finding you a rider".
          endLiveActivity(rideId, {
            stage: "cancelled",
            headline: "Delivery cancelled",
            detail: "You cancelled this delivery",
            updatedAt: Date.now(),
          }).catch(() => undefined);
          router.replace("/(tabs)/home");
        } else {
          showSheet({
            title: "Couldn't cancel",
            message: "Please try again in a moment.",
            actions: [
              {
                label: "Got it",
                variant: "primary",
                onPress: () => {},
              },
            ],
          });
        }
      })
      .catch((error: any) => {
        console.error("[FindingRider] Error cancelling ride:", error);
        showSheet({
          title: "Couldn't cancel",
          message: "Please try again in a moment.",
          actions: [
            {
              label: "Got it",
              variant: "primary",
              onPress: () => {},
            },
          ],
        });
      });
  }, [isPairing, socket, rideId, dispatch, router, showSheet]);

  const handleCancel = () => {
    if (!isPairing) {
      showSheet({
        title: "Can't cancel",
        message:
          "This ride has already been accepted by a rider and can no longer be cancelled.",
        actions: [
          {
            label: "Got it",
            variant: "primary",
            onPress: () => {},
          },
        ],
      });
      return;
    }

    showSheet({
      title: "Cancel ride?",
      message: "Are you sure you want to cancel this ride request?",
      actions: [
        {
          label: "Yes, cancel",
          variant: "destructive",
          onPress: performCancel,
        },
        {
          label: "Keep searching",
          variant: "secondary",
          onPress: () => {},
        },
      ],
    });
  };

  const handleRetry = () => {
    setSecondsElapsed(0);
    setTimedOut(false);
    setRideFlags({
      pairing: true,
      accepted: false,
      started: false,
      completed: false,
      cancelled: false,
    });
    if (socket && rideId) socket.emit("joinRide", rideId);
  };

  const handleViewReceipt = () => {
    if (!rideId) {
      showSheet({
        title: "Error",
        message: "Ride ID is missing",
        actions: [
          {
            label: "Got it",
            variant: "primary",
            onPress: () => {},
          },
        ],
      });
      return;
    }

    if (!rideDetails) {
      showSheet({
        title: "Error",
        message: "Ride details aren't loaded yet",
        actions: [
          {
            label: "Got it",
            variant: "primary",
            onPress: () => {},
          },
        ],
      });
      return;
    }

    router.push({
      pathname: "/(book)/receipt",
      params: {
        rideData: JSON.stringify(rideDetails),
      },
    });
  };

  const handleSaveRating = async () => {
    if (rating < 1 || submittingRate) return;
    setSubmittingRate(true);
    try {
      const comment = [
        selectedTags.length > 0 ? selectedTags.join(", ") : "",
        ratingComment.trim(),
      ]
        .filter(Boolean)
        .join(" — ");

      if (!rideId) return;
      // Saved on the server (one rating per side per finished ride).
      await reviewApi.submit(rideId, rating, comment);
      setRatingSubmitted(true);
      setRateOpen(false);
    } catch (e: any) {
      if (apiCode(e) === "ALREADY_REVIEWED") {
        setRatingSubmitted(true);
        setRateOpen(false);
      }
      showSheet({
        title: apiCode(e) === "ALREADY_REVIEWED" ? "Already rated" : "Couldn't save rating",
        message: apiMessage(e, "Please check your connection and try again."),
        actions: [{ label: "Got it", variant: "primary", onPress: () => {} }],
      });
    } finally {
      setSubmittingRate(false);
    }
  };

  const handleSaveReport = async () => {
    if (!selectedReason || submittingReport) return;
    setSubmittingReport(true);
    try {
      if (!rideId) return;
      // Creates a "Report ride" support ticket (support admins are notified).
      await supportApi.create({
        category: "report_ride",
        rideId,
        reason: selectedReason,
        message: reportDetails.trim() || selectedReason,
      });
      setReportSubmitted(true);
      setReportOpen(false);
    } catch (e: any) {
      showSheet({
        title: "Couldn't send report",
        message: apiMessage(e, "Please check your connection and try again."),
        actions: [{ label: "Got it", variant: "primary", onPress: () => {} }],
      });
    } finally {
      setSubmittingReport(false);
    }
  };

  const ctaConfig: Record<
    Phase,
    {
      label: string;
      icon: keyof typeof Ionicons.glyphMap;
      onPress: () => void;
    } | null
  > = {
    pairing: { label: "Cancel ride", icon: "close", onPress: handleCancel },
    accepted: null,
    started: isPaid
      ? {
          label: "View Receipt",
          icon: "receipt-outline",
          onPress: handleViewReceipt,
        }
      : { label: "Pay for delivery", icon: "cash-outline", onPress: handlePay },
    completed: isPaid
      ? {
          label: "View Receipt",
          icon: "receipt-outline",
          onPress: handleViewReceipt,
        }
      : { label: "Pay for delivery", icon: "cash-outline", onPress: handlePay },
    cancelled: {
      label: "Book again",
      icon: "refresh",
      onPress: () => router.replace("/(tabs)/home"),
    },
    timeout: { label: "Search again", icon: "refresh", onPress: handleRetry },
  };

  const primaryCta = ctaConfig[phase];
  const statusStyle = PHASE_STATUS_STYLES[phase];

  const allCoords = [
    pickup,
    ...dropoffs.map((d: any) => ({
      latitude: d.deliveryLatitude,
      longitude: d.deliveryLongitude,
    })),
  ];
  if (riderLoc) allCoords.push(riderLoc);

  const latitudes = allCoords.map((c: any) => c.latitude);
  const longitudes = allCoords.map((c: any) => c.longitude);

  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);

  const region = {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.8, 0.05),
    longitudeDelta: Math.max((maxLng - minLng) * 1.8, 0.05),
  };

  const itemsList: any[] = dropoffs[0]?.items ?? [];

  const showRiderCard =
    (isAccepted || isStarted || isCompleted) && !!riderSource;

  const sheetSurface = modalColors(isDark).surface;

  const rateTranslateY = rateSlide.interpolate({
    inputRange: [0, 1],
    outputRange: [420, 0],
  });

  const reportTranslateY = reportSlide.interpolate({
    inputRange: [0, 1],
    outputRange: [460, 0],
  });

  const trackingCode = (rideDetails as any)?.trackingCode ?? null;

  const pickupPhotos: { id?: string; url: string; uploadedAt?: string }[] =
    Array.isArray(rideDetails?.pickupPhotos) && rideDetails.pickupPhotos.length
      ? rideDetails.pickupPhotos
      : rideDetails?.pickupPhoto?.url
        ? [rideDetails.pickupPhoto]
        : [];

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
      />

      <MapView
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        region={region}
        customMapStyle={isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
        userInterfaceStyle={isDark ? "dark" : "light"}
      >
        {/* Pickup marker(s) */}
        {isMultiPickup ? (
          pickupList
            .filter((p: any) => p?.pickupLatitude && p?.pickupLongitude)
            .map((p: any, i: number) => (
              <Marker
                key={`pick-${i}`}
                coordinate={{ latitude: p.pickupLatitude, longitude: p.pickupLongitude }}
                anchor={{ x: 0.5, y: 0.5 }}
              >
                <View style={styles.pickupDot}>
                  <AppText size={11} weight="bold" color={tc("#FFFFFF")}>
                    {i + 1}
                  </AppText>
                </View>
              </Marker>
            ))
        ) : (
          <Marker coordinate={pickup} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.pickupDot}>
              <Ionicons name="location" size={14} color={tc("#FFFFFF")} />
            </View>
          </Marker>
        )}

        {/* Dropoff markers */}
        {dropoffs.map((d: any, i: number) => (
          <Marker
            key={`drop-${i}`}
            coordinate={{
              latitude: d.deliveryLatitude,
              longitude: d.deliveryLongitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.dropoffDot}>
              <Ionicons name="flag" size={12} color={tc("#FFFFFF")} />
            </View>
          </Marker>
        ))}

        {/* Rider marker */}
        {riderLoc && (
          <Marker coordinate={riderLoc} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.riderMarker}>
              <Image source={riderImageSource} style={styles.riderMarkerImg} />
            </View>
          </Marker>
        )}

        {/* Road routes */}
        {Object.entries({ ...legSegments, ...routeSegments }).map(([key, coords]) => (
          <Polyline
            key={key}
            coordinates={coords}
            strokeColor={tc(key.startsWith("rider") ? ACCENT : INK)}
            strokeWidth={key.startsWith("rider") ? 4 : 3}
            lineCap="round"
            lineJoin="round"
          />
        ))}
      </MapView>

      <LinearGradient
        colors={["rgba(0,0,0,0.14)", "rgba(0,0,0,0)"]}
        style={styles.topScrim}
        pointerEvents="none"
      />

      <GlassBackButton style={styles.backBtn} onPress={goBack} />

      {/* Support — Support centre or report this ride */}
      <GlassIconButton
        icon="headset-outline"
        label="Support"
        style={styles.supportBtn}
        onPress={() =>
          showSheet({
            title: "Need help with this ride?",
            message: trackingCode
              ? `Order #${trackingCode}. Report a problem with this ride or open the Support centre.`
              : "Report a problem with this ride or open the Support centre.",
            actions: [
              { label: "Report this ride", variant: "primary", onPress: () => setReportComposeOpen(true) },
              { label: "Support centre", variant: "secondary", onPress: () => setSupportHubOpen(true) },
            ],
          })
        }
      />

      <Animated.View
        style={[
          styles.bottomCard,
          { opacity: fadeAnim, backgroundColor: theme.background },
        ]}
      >
        {initialLoading ? (
          <>
            <View style={{ paddingBottom: 0 }}>
              <View style={styles.dragHandle} />
            </View>
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 8, paddingTop: 8 }}
            >
              <ReceiptCardSkeleton />
            </ScrollView>
          </>
        ) : (
          <>
            <View style={{ paddingBottom: 0 }}>
              <View style={styles.dragHandle} />

              <View style={styles.cardHeaderRow}>
                <View>
                  <AppText size={16} weight="regular" color={tc(CARD_MUTED)}>
                    Amount
                  </AppText>
                  <AppText
                    size={15}
                    weight="bold"
                    color={tc(CARD_TEXT)}
                    style={[styles.monoText, { marginTop: 2 }]}
                  >
                    <AppText size={32} weight="bold" color={tc(CARD_TEXT)}>
                      ₦{totalAmount.toLocaleString()}
                    </AppText>
                  </AppText>
                </View>

                <View style={styles.headerRightRow}>
                  <Pressable
                    onPress={onRefresh}
                    disabled={refreshing}
                    style={styles.refreshIconBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Animated.View style={{ transform: [{ rotate: spin }] }}>
                      <Ionicons
                        name="refresh"
                        size={16}
                        color={tc(CARD_TEXT)}
                      />
                    </Animated.View>
                  </Pressable>

                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: tbg(statusStyle.bg) },
                    ]}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: tbg(statusStyle.fg) },
                      ]}
                    />
                    <AppText
                      size={11}
                      weight="bold"
                      color={tc(statusStyle.fg)}
                      style={{ marginLeft: 6 }}
                    >
                      {PHASE_LABEL[phase]}
                    </AppText>
                  </View>
                </View>
              </View>
            </View>
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingBottom: 8,
                paddingTop: 8,
              }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={tc(ACCENT)}
                  colors={[ACCENT]}
                />
              }
            >
              <AppText
                size={13}
                color={tc(CARD_MUTED)}
                style={{ marginTop: 6 }}
              >
                {PHASE_DESCRIPTION[phase]}
              </AppText>
              {(isPairing || isAccepted || isStarted || isCompleted) && (
                <View style={{ marginTop: 18, marginBottom: 6 }}>
                  <PhaseRail phase={phase} />
                </View>
              )}

              {phase === "pairing" && (
                <View style={styles.centerBlock}>
                  <RadarPulse color={tc(ACCENT)} />
                  <AppText
                    size={17}
                    weight="bold"
                    color={tc(CARD_TEXT)}
                    style={{ marginTop: 18 }}
                  >
                    Finding you a rider...
                  </AppText>
                  <AppText
                    size={13}
                    color={tc(CARD_MUTED)}
                    style={{ marginTop: 4 }}
                  >
                    {nearbyCount > 0
                      ? `Matching with ${nearbyCount} rider${
                          nearbyCount === 1 ? "" : "s"
                        } nearby`
                      : "Matching with nearby riders in your area"}
                  </AppText>
                  <View style={styles.timerPill}>
                    <Ionicons
                      name="time-outline"
                      size={14}
                      color={tc(CARD_MUTED)}
                    />
                    <AppText
                      size={13}
                      weight="bold"
                      color={tc(CARD_MUTED)}
                      style={[styles.monoText, { marginLeft: 6 }]}
                    >
                      {mm}:{ss}
                    </AppText>
                  </View>
                </View>
              )}

              {phase === "timeout" && (
                <View style={styles.centerBlock}>
                  <View style={styles.iconCircleLg}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={30}
                      color={tc(CARD_MUTED)}
                    />
                  </View>
                  <AppText
                    size={17}
                    weight="bold"
                    color={tc(CARD_TEXT)}
                    style={{ marginTop: 14 }}
                  >
                    No riders available right now
                  </AppText>
                  <AppText
                    size={13}
                    color={tc(CARD_MUTED)}
                    style={{ marginTop: 4, textAlign: "center" }}
                  >
                    We couldn't find a nearby rider. You can try again or
                    cancel.
                  </AppText>
                </View>
              )}

              {isCancelled && (
                <View style={styles.centerBlock}>
                  <View
                    style={[
                      styles.iconCircleLg,
                      { backgroundColor: tbg(DANGER_DIM) },
                    ]}
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={30}
                      color={tc(DANGER)}
                    />
                  </View>
                  <AppText
                    size={17}
                    weight="bold"
                    color={tc(CARD_TEXT)}
                    style={{ marginTop: 14 }}
                  >
                    Ride cancelled
                  </AppText>
                  <AppText
                    size={13}
                    color={tc(CARD_MUTED)}
                    style={{ marginTop: 4, textAlign: "center" }}
                  >
                    This ride request has been cancelled.
                  </AppText>
                </View>
              )}

              {isCompleted && (
                <View style={styles.centerBlock}>
                  <View
                    style={[
                      styles.iconCircleLg,
                      { backgroundColor: tbg(SUCCESS_DIM) },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={30}
                      color={tc(SUCCESS)}
                    />
                  </View>
                  <AppText
                    size={17}
                    weight="bold"
                    color={tc(CARD_TEXT)}
                    style={{ marginTop: 14 }}
                  >
                    Delivered
                  </AppText>
                  <AppText
                    size={13}
                    color={tc(CARD_MUTED)}
                    style={{ marginTop: 4, textAlign: "center" }}
                  >
                    Your delivery has been completed successfully.
                  </AppText>
                </View>
              )}

              {!!rideDetails && (
                <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                  <TrackingCode ride={rideDetails} />
                  {!isCancelled && !isCompleted && (
                    <Pressable
                      onPress={shareTracking}
                      disabled={sharingLink}
                      style={({ pressed }) => [pinStyles.shareChip, { opacity: pressed || sharingLink ? 0.7 : 1, backgroundColor: tbg(INK, "INK") }]}
                      accessibilityRole="button"
                      accessibilityLabel="Share live tracking"
                    >
                      {sharingLink ? (
                        <ActivityIndicator size="small" color={tc("#FFFFFF")} />
                      ) : (
                        <Ionicons name="share-social-outline" size={15} color={tc("#FFFFFF")} />
                      )}
                      <AppText size={12.5} weight="bold" color={tc("#FFFFFF")}>
                        Share live tracking
                      </AppText>
                    </Pressable>
                  )}
                </View>
              )}

              {/* Delivery PIN — only the sender sees it; the receiver gives it to the rider */}
              {pinRequired && !isCancelled && (
                <View style={monoReceipt.summaryContainer}>
                  <View style={monoReceipt.receiptHeader}>
                    <AppText size={13} weight="bold" color={tc(MONO_INK)} style={[monoReceipt.monoText, { letterSpacing: 1.5 }]}>
                      DELIVERY PIN
                    </AppText>
                    <Ionicons
                      name={pinInfo?.verified || isCompleted ? "shield-checkmark" : "keypad-outline"}
                      size={20}
                      color={tc(MONO_INK)}
                    />
                  </View>
                  <View style={monoReceipt.dashedRule} />
                  <View style={{ paddingHorizontal: 20, paddingVertical: 14 }}>
                    {pinInfo?.code ? (
                      <>
                        <View style={pinStyles.digits} accessibilityLabel={`Delivery PIN ${pinInfo.code.split("").join(" ")}`}>
                          {pinInfo.code.split("").map((d, i) => (
                            <View key={i} style={[pinStyles.digitBox, { borderColor: tbd(MONO_INK), backgroundColor: tbg(MONO_GRAY_100) }]}>
                              <AppText size={26} weight="bold" color={tc(MONO_INK)} style={monoReceipt.monoText}>
                                {d}
                              </AppText>
                            </View>
                          ))}
                        </View>
                        <AppText size={12.5} color={tc(MONO_GRAY_500)} style={{ marginTop: 10, textAlign: "center" }}>
                          {isCompleted || pinInfo.verified
                            ? pinInfo.bypassed
                              ? "Completed without the PIN (approved by Pickars)."
                              : "PIN confirmed — delivered to the right person."
                            : "The rider must enter this PIN to complete the delivery. Riders never see it."}
                        </AppText>
                        {!isCompleted && !pinInfo.verified && (
                          <View
                            style={[
                              pinStyles.secretNotice,
                              {
                                backgroundColor: isDark ? "rgba(255,159,10,0.14)" : "#FFF7E6",
                                borderColor: isDark ? "rgba(255,159,10,0.45)" : "#F5C26B",
                              },
                            ]}
                            accessibilityRole="alert"
                          >
                            <Ionicons name="lock-closed" size={16} color={isDark ? "#FFB340" : "#9A5B00"} style={{ marginTop: 1 }} />
                            <View style={{ flex: 1 }}>
                              <AppText size={13} weight="bold" color={isDark ? "#FFD08A" : "#7A4800"}>
                                Keep this PIN secret
                              </AppText>
                              <AppText size={12.5} color={isDark ? "#F5DDB5" : "#7A4800"} style={{ marginTop: 2 }}>
                                Only share it with the rider — or let your receiver share it — once the package is safely handed over. Never give it out in advance.
                              </AppText>
                            </View>
                          </View>
                        )}
                        {!isCompleted && !pinInfo.verified && (
                          <View style={pinStyles.actions}>
                            <Pressable
                              onPress={copyPin}
                              style={({ pressed }) => [pinStyles.actionBtn, { borderColor: tbd(MONO_INK), opacity: pressed ? 0.7 : 1 }]}
                              accessibilityRole="button"
                              accessibilityLabel="Copy Delivery PIN"
                            >
                              <Ionicons name="copy-outline" size={16} color={tc(MONO_INK)} />
                              <AppText size={13} weight="bold" color={tc(MONO_INK)}>
                                Copy PIN
                              </AppText>
                            </Pressable>
                            <Pressable
                              onPress={sharePin}
                              style={({ pressed }) => [pinStyles.actionBtn, { backgroundColor: tbg(MONO_INK, "INK"), borderColor: tbd(MONO_INK), opacity: pressed ? 0.7 : 1 }]}
                              accessibilityRole="button"
                              accessibilityLabel="Share Delivery PIN"
                            >
                              <Ionicons name="share-outline" size={16} color={tc("#FFFFFF")} />
                              <AppText size={13} weight="bold" color={tc("#FFFFFF")}>
                                Share PIN
                              </AppText>
                            </Pressable>
                          </View>
                        )}
                      </>
                    ) : (
                      <AppText size={12.5} color={tc(MONO_GRAY_500)}>
                        {pinError ? "Couldn't load your Delivery PIN. Pull down to refresh." : "Loading your Delivery PIN…"}
                      </AppText>
                    )}
                  </View>
                </View>
              )}

              {/* Rider card */}
              {showRiderCard && (
                <View style={styles.riderRow}>
                  <Pressable
                    onPress={() => setShowRiderProfile(true)}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${riderDisplayName}'s profile`}
                    hitSlop={6}
                    style={{ flexDirection: "row", alignItems: "center", flex: 1 }}
                  >
                  <Image source={riderImageSource} style={styles.riderAvatar} />
                  <View style={{ flex: 1, marginLeft: 14 }}>
                    <AppText size={17} weight="bold" color={tc("#fff")}>
                      {riderDisplayName}
                    </AppText>
                    <AppText size={12} color={tc("rgba(255,255,255,0.7)")} style={{ marginTop: 2 }}>
                      Tap to view profile
                    </AppText>
                    {riderSource?.plateNumber && (
                      <View style={{ marginTop: 2 }}>
                        <AppText
                          size={12}
                          weight="bold"
                          color={tc("#fff")}
                          style={styles.monoText}
                        >
                          {riderSource.plateNumber}
                        </AppText>
                      </View>
                    )}
                    {/* Live ETA from the server's rideEta event — the same
                        number the Live Activity card shows. */}
                    {!isCompleted && !isCancelled && !!etaStatusLine && (
                      <View style={{ marginTop: 4, flexDirection: "row", alignItems: "center" }}>
                        <Ionicons name="navigate-outline" size={12} color={tc("rgba(255,255,255,0.75)")} />
                        <AppText
                          size={12}
                          weight="bold"
                          color={tc("rgba(255,255,255,0.75)")}
                          style={{ marginLeft: 5 }}
                        >
                          {etaStatusLine}
                        </AppText>
                      </View>
                    )}
                  </View>
                  </Pressable>

                  {/* Chat & calls close when the ride ends (server enforces too). */}
                  {!isCompleted && !isCancelled && (
                    <View style={styles.contactBtnRow}>
                      <Pressable
                        onPress={handleMessageRider}
                        style={[
                          styles.contactCircleOutline,
                          { backgroundColor: tbg("#ffffff12") },
                        ]}
                      >
                        <Ionicons
                          name="chatbubble-ellipses"
                          size={17}
                          color={tc("#fff")}
                        />
                      </Pressable>
                      <Pressable
                        onPress={handleCallRider}
                        style={styles.contactCircle}
                      >
                        <Ionicons name="call" size={17} color={tc("#FFF")} />
                      </Pressable>
                    </View>
                  )}
                </View>
              )}

              {/* Delivery details — strictly black / white / gray. No
                  accent color anywhere in this card, by design. */}
              {showRiderCard && (
                <View style={monoReceipt.summaryContainer}>
                  <View style={monoReceipt.ticketNotchLeft} />
                  <View style={monoReceipt.ticketNotchRight} />

                  <View style={monoReceipt.receiptHeader}>
                    <AppText
                      size={13}
                      weight="bold"
                      color={tc(MONO_INK)}
                      style={[monoReceipt.monoText, { letterSpacing: 1.5 }]}
                    >
                      DELIVERY DETAILS
                    </AppText>
                    <Ionicons
                      name="receipt-outline"
                      size={22}
                      color={tc(MONO_INK)}
                    />
                  </View>

                  <View style={monoReceipt.dashedRule} />

                  {pickupList.map((p: any, pi: number) => (
                    <View
                      key={p?._id || `pickup-${pi}`}
                      style={[monoReceipt.addressRow, pi > 0 && { marginTop: 8 }]}
                    >
                      <View style={monoReceipt.iconCircle}>
                        {isMultiPickup ? (
                          <AppText size={11} weight="bold" color={tc(MONO_INK)} style={monoReceipt.monoText}>
                            {pi + 1}
                          </AppText>
                        ) : (
                          <Ionicons
                            name="location"
                            color={tc(MONO_INK)}
                            size={16}
                          />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText
                          size={10}
                          weight="bold"
                          color={tc(MONO_GRAY_500)}
                          style={[monoReceipt.monoText, { letterSpacing: 0.8 }]}
                        >
                          {isMultiPickup ? `PICKUP ${pi + 1} OF ${pickupList.length}` : "PICKUP"}
                        </AppText>
                        <AppText
                          size={14}
                          weight="bold"
                          color={tc(MONO_INK)}
                          numberOfLines={2}
                        >
                          {p?.pickupAddress || "Port Harcourt, Rivers"}
                        </AppText>
                        {isMultiPickup && (p?.senderName || p?.notes) ? (
                          <AppText size={12} color={tc(MONO_GRAY_500)} numberOfLines={2} style={{ marginTop: 2 }}>
                            {[p.senderName, p.notes].filter(Boolean).join(" · ")}
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  ))}

                  {dropoffs.map((dropoff: any, index: number) => (
                    <View
                      key={dropoff.id || index}
                      style={[
                        monoReceipt.addressRow,
                        { marginTop: index === 0 ? 0 : 8 },
                      ]}
                    >
                      <View style={monoReceipt.iconCircleOutline}>
                        <Ionicons
                          name="location"
                          color={tc(MONO_INK)}
                          size={16}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText
                          size={10}
                          weight="bold"
                          color={tc(MONO_GRAY_500)}
                          style={[monoReceipt.monoText, { letterSpacing: 0.8 }]}
                        >
                          DROPOFF {dropoffs.length > 1 ? `#${index + 1}` : ""}
                        </AppText>
                        <AppText
                          size={14}
                          weight="bold"
                          color={tc(MONO_INK)}
                          numberOfLines={2}
                        >
                          {dropoff.deliveryAddress}
                        </AppText>
                        <AppText
                          size={13}
                          color={tc(MONO_GRAY_500)}
                          style={{ marginTop: 2 }}
                        >
                          {dropoff.receiverName} • {dropoff.receiverPhoneNumber}
                        </AppText>
                      </View>
                    </View>
                  ))}

                  {itemsList.length > 0 && (
                    <>
                      <View style={monoReceipt.dashedRule} />
                      <View style={monoReceipt.itemsSection}>
                        <AppText
                          size={11}
                          weight="bold"
                          color={tc(MONO_GRAY_500)}
                          style={[
                            monoReceipt.monoText,
                            { letterSpacing: 1.2, marginBottom: 10 },
                          ]}
                        >
                          ITEMS
                        </AppText>

                        {itemsList.map((item: any, idx: number) => (
                          <View key={idx} style={monoReceipt.itemRow}>
                            <AppText size={14} color={tc(MONO_INK)}>
                              - {item.itemName}
                            </AppText>
                            {item.quantity && (
                              <AppText
                                size={13}
                                color={tc(MONO_GRAY_500)}
                                style={monoReceipt.monoText}
                              >
                                x{item.quantity}
                              </AppText>
                            )}
                          </View>
                        ))}
                      </View>
                    </>
                  )}

                  <View style={monoReceipt.dashedRule} />

                  <View style={monoReceipt.footerRow}>
                    <AppText
                      size={12.5}
                      weight="bold"
                      color={tc(MONO_GRAY_500)}
                      style={[monoReceipt.monoText, { letterSpacing: 0.5 }]}
                    >
                      TOTAL
                    </AppText>
                    <AppText
                      size={19}
                      weight="bold"
                      color={tc(MONO_INK)}
                      style={monoReceipt.monoText}
                    >
                      ₦{totalAmount.toLocaleString()}
                    </AppText>
                  </View>
                </View>
              )}

              {/* Parcel photos — appear live as the rider takes them at pickup.
                  Compact row here; the photos open in a bottom sheet. */}
              {pickupPhotos.length > 0 && (
                <Pressable
                  onPress={() => setPhotosSheet(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${pickupPhotos.length} parcel photo${pickupPhotos.length === 1 ? "" : "s"}`}
                  style={({ pressed }) => [monoReceipt.summaryContainer, pressed && { opacity: 0.85 }]}
                >
                  <View style={photoStyles.row}>
                    <View style={photoStyles.stack}>
                      {pickupPhotos.slice(0, 3).map((p, i) => (
                        <View
                          key={p.id ?? p.url}
                          style={[
                            photoStyles.stackThumb,
                            // ring = card colour, in both modes
                            { borderColor: tbg("#FFFFFF", "summaryContainer"), marginLeft: i === 0 ? 0 : -18, zIndex: 3 - i },
                          ]}
                        >
                          <Image source={{ uri: p.url }} style={photoStyles.thumb} />
                        </View>
                      ))}
                    </View>
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <AppText
                        size={13}
                        weight="bold"
                        color={tc(MONO_INK)}
                        style={[monoReceipt.monoText, { letterSpacing: 1.5 }]}
                      >
                        {`PARCEL PHOTOS (${pickupPhotos.length})`}
                      </AppText>
                      <AppText size={12} color={tc(MONO_GRAY_500)} style={{ marginTop: 2 }}>
                        Taken by your rider at pickup · Tap to view
                      </AppText>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={tc(MONO_INK)} />
                  </View>
                </Pressable>
              )}

              {/* Post-ride actions — below Delivery Details, matching its monochrome receipt theme */}
              {(isCompleted || isCancelled) && !!rideId && (
                <View style={monoReceipt.summaryContainer}>
                  <View style={monoReceipt.ticketNotchLeft} />
                  <View style={monoReceipt.ticketNotchRight} />

                  <View style={monoReceipt.receiptHeader}>
                    <AppText
                      size={13}
                      weight="bold"
                      color={tc(MONO_INK)}
                      style={[monoReceipt.monoText, { letterSpacing: 1.5 }]}
                    >
                      {isCompleted ? "FEEDBACK & SUPPORT" : "RIDE SUPPORT"}
                    </AppText>
                    <Ionicons
                      name={isCompleted ? "star-outline" : "flag-outline"}
                      size={20}
                      color={tc(MONO_INK)}
                    />
                  </View>

                  <View style={monoReceipt.dashedRule} />

                  <View style={monoReceipt.postRideBody}>
                    {isCompleted && (
                      <>
                        <Pressable
                          onPress={() => setRateOpen(true)}
                          style={({ pressed }) => [
                            monoReceipt.actionRow,
                            pressed && { opacity: 0.68 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Rate ${riderDisplayName}`}
                        >
                          <View style={monoReceipt.iconCircleOutline}>
                            <Ionicons
                              name={ratingSubmitted ? "star" : "star-outline"}
                              size={17}
                              color={tc(MONO_INK)}
                            />
                          </View>

                          <View style={{ flex: 1 }}>
                            <View style={monoReceipt.actionTitleRow}>
                              <AppText
                                size={14}
                                weight="bold"
                                color={tc(MONO_INK)}
                              >
                                {ratingSubmitted
                                  ? "Rider rated"
                                  : "Rate your rider"}
                              </AppText>
                              {ratingSubmitted && (
                                <View style={monoReceipt.actionStatusPill}>
                                  <AppText
                                    size={10}
                                    weight="bold"
                                    color={tc(MONO_INK)}
                                    style={monoReceipt.monoText}
                                  >
                                    {`${rating}/5`}
                                  </AppText>
                                </View>
                              )}
                            </View>
                            <AppText
                              size={12.5}
                              color={tc(MONO_GRAY_500)}
                              style={{ marginTop: 2, lineHeight: 17 }}
                            >
                              {ratingSubmitted
                                ? `Thanks for rating your delivery with ${riderDisplayName}`
                                : `Share feedback on your delivery with ${riderDisplayName}`}
                            </AppText>
                          </View>

                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={tc(MONO_INK)}
                          />
                        </Pressable>

                        <View style={monoReceipt.actionRowDivider} />
                      </>
                    )}

                    <Pressable
                      onPress={() => setReportOpen(true)}
                      style={({ pressed }) => [
                        monoReceipt.actionRow,
                        pressed && { opacity: 0.68 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Report an issue"
                    >
                      <View style={monoReceipt.iconCircleOutline}>
                        <Ionicons
                          name={
                            reportSubmitted
                              ? "checkmark-circle-outline"
                              : "flag-outline"
                          }
                          size={17}
                          color={tc(MONO_INK)}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <View style={monoReceipt.actionTitleRow}>
                          <AppText size={14} weight="bold" color={tc(MONO_INK)}>
                            {reportSubmitted
                              ? "Issue reported"
                              : "Report an issue"}
                          </AppText>
                          {reportSubmitted && (
                            <View style={monoReceipt.actionStatusPill}>
                              <AppText
                                size={10}
                                weight="bold"
                                color={tc(MONO_INK)}
                                style={monoReceipt.monoText}
                              >
                                SENT
                              </AppText>
                            </View>
                          )}
                        </View>
                        <AppText
                          size={12.5}
                          color={tc(MONO_GRAY_500)}
                          style={{ marginTop: 2, lineHeight: 17 }}
                        >
                          {reportSubmitted
                            ? "Our support team has received your report"
                            : "Let our support team know if something went wrong"}
                        </AppText>
                      </View>

                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={tc(MONO_INK)}
                      />
                    </Pressable>
                  </View>
                </View>
              )}
            </ScrollView>

            {primaryCta && (
              <View style={styles.footerContainer}>
                <Pressable
                  onPress={primaryCta.onPress}
                  style={{ borderRadius: RADIUS.pill, overflow: "hidden" }}
                >
                  <View style={[styles.ctaBar, { backgroundColor: tbg(INK) }]}>
                    <View
                      style={[
                        styles.ctaCircle,
                        { backgroundColor: tbg(ACCENT) },
                      ]}
                    >
                      <Ionicons
                        name={primaryCta.icon}
                        size={17}
                        color={tc("#FFFFFF")}
                      />
                    </View>
                    <AppText
                      size={15}
                      weight="bold"
                      color={tc("#FFFFFF")}
                      style={{ flex: 1, marginLeft: 14 }}
                    >
                      {primaryCta.label}
                    </AppText>
                    <View style={styles.ctaCircleOutline}>
                      <Ionicons
                        name="arrow-forward"
                        size={16}
                        color={tc(INK)}
                      />
                    </View>
                  </View>
                </Pressable>

                {phase === "timeout" && (
                  <Pressable
                    onPress={handleCancel}
                    style={{ alignSelf: "center", marginTop: 14 }}
                  >
                    <AppText size={14} weight="bold" color={tc(CARD_MUTED)}>
                      Cancel ride
                    </AppText>
                  </Pressable>
                )}
              </View>
            )}
          </>
        )}
      </Animated.View>

      <SupportHubSheet visible={supportHubOpen} onClose={() => setSupportHubOpen(false)} />
      {!!rideId && (
        <SupportComposeSheet
          visible={reportComposeOpen}
          onClose={() => setReportComposeOpen(false)}
          category="report_ride"
          rideId={rideId}
          trackingCode={trackingCode}
          onCreated={() => setReportSubmitted(true)}
        />
      )}

      {/* Parcel photos sheet (grid + large viewer); "Full screen" opens the viewer below once it has closed */}
      <ParcelPhotosSheet
        visible={photosSheet}
        photos={pickupPhotos}
        onClose={() => setPhotosSheet(false)}
        onFullScreen={(i) => setPhotoViewer(i)}
      />

      {/* Full-screen parcel photo viewer (swipe between photos) */}
      <Modal
        visible={photoViewer !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPhotoViewer(null)}
      >
        <View style={photoStyles.viewer}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: (photoViewer ?? 0) * SCREEN_WIDTH, y: 0 }}
          >
            {pickupPhotos.map((p) => (
              <View key={p.id ?? p.url} style={photoStyles.page}>
                <Image source={{ uri: p.url }} style={photoStyles.full} resizeMode="contain" />
              </View>
            ))}
          </ScrollView>
          <Pressable
            onPress={() => setPhotoViewer(null)}
            style={photoStyles.viewerClose}
            hitSlop={10}
            accessibilityLabel="Close photo"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
          {pickupPhotos.length > 1 && (
            <AppText size={12} color="#FFFFFF" style={photoStyles.viewerHint}>
              Swipe to see all {pickupPhotos.length} photos
            </AppText>
          )}
        </View>
      </Modal>

      {/* Bottom sheet — replaces all Alert.alert calls */}
      <BottomSheetModal
        visible={sheetVisible}
        config={sheetConfig}
        onClose={hideSheet}
      />

      {/* Rate Rider Modal */}
      <Modal
        visible={rateOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setRateOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height" /* Android is edge-to-edge: the window no longer resizes for the keyboard */}
          style={sheetStyles.root}
        >
          <BlurBackdrop
            opacity={rateBackdrop}
            onPress={() => setRateOpen(false)}
          />

          <Animated.View
            style={[
              sheetStyles.sheet,
              {
                backgroundColor: sheetSurface,
                transform: [{ translateY: rateTranslateY }],
              },
            ]}
          >
            <View style={sheetStyles.handle} />

            <View style={postModalStyles.header}>
              <View style={{ flex: 1 }}>
                <AppText
                  size={11}
                  weight="bold"
                  color={tc(MONO_GRAY_500)}
                  style={[styles.monoText, { letterSpacing: 1.2 }]}
                >
                  DELIVERY RATING
                </AppText>
                <AppText
                  size={18}
                  weight="bold"
                  color={tc(MONO_INK)}
                  style={{ marginTop: 3 }}
                >
                  Rate {riderDisplayName}
                </AppText>
              </View>

              <Pressable
                onPress={() => setRateOpen(false)}
                hitSlop={8}
                style={postModalStyles.closeBtn}
              >
                <Ionicons name="close" size={18} color={tc(MONO_INK)} />
              </Pressable>
            </View>

            <ScrollView
              style={sheetStyles.body}
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
            <View style={postModalStyles.starsCard}>
              <View style={postModalStyles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= rating;
                  return (
                    <Pressable
                      key={star}
                      onPress={() => setRating(star)}
                      hitSlop={6}
                      style={postModalStyles.starBtn}
                    >
                      <Ionicons
                        name={active ? "star" : "star-outline"}
                        size={32}
                        color={tc(active ? MONO_INK : MONO_GRAY_500)}
                      />
                    </Pressable>
                  );
                })}
              </View>
              <AppText
                size={12}
                weight="semibold"
                color={tc(rating > 0 ? MONO_INK : MONO_GRAY_500)}
                style={{ marginTop: 8 }}
              >
                {rating > 0
                  ? `${RATING_LABELS[rating]} (${rating}/5)`
                  : "Tap a star to rate your experience"}
              </AppText>
            </View>

            <View style={postModalStyles.tagsWrap}>
              {QUICK_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    onPress={() => toggleTag(tag)}
                    style={[
                      postModalStyles.tagChip,
                      active && postModalStyles.tagChipActive,
                    ]}
                  >
                    <AppText
                      size={12}
                      weight={active ? "bold" : "medium"}
                      color={tc(active ? "#FFFFFF" : MONO_INK)}
                    >
                      {tag}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={ratingComment}
              onChangeText={setRatingComment}
              placeholder="Add an optional note..."
              placeholderTextColor={tc(MONO_GRAY_500)}
              multiline
              style={[
                postModalStyles.input,
                {
                  color: tc(MONO_INK),
                  borderColor: isDark ? "#FFFFFF45" : "#66666645",
                  backgroundColor: tbg(CARD_SURFACE),
                },
              ]}
            />
            </ScrollView>

            <Pressable
              onPress={handleSaveRating}
              disabled={rating < 1 || submittingRate}
              style={[
                sheetStyles.btn,
                sheetStyles.btnPrimary,
                (rating < 1 || submittingRate) && { opacity: 0.45 },
              ]}
            >
              <AppText size={15} weight="bold" color={tc("#FFFFFF")}>
                {submittingRate ? "Submitting..." : "Submit rating"}
              </AppText>
            </Pressable>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Report Issue Modal */}
      <Modal
        visible={reportOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setReportOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height" /* Android is edge-to-edge: the window no longer resizes for the keyboard */}
          style={sheetStyles.root}
        >
          <BlurBackdrop
            opacity={reportBackdrop}
            onPress={() => setReportOpen(false)}
          />

          <Animated.View
            style={[
              sheetStyles.sheet,
              {
                backgroundColor: sheetSurface,
                transform: [{ translateY: reportTranslateY }],
              },
            ]}
          >
            <View style={sheetStyles.handle} />

            <View style={postModalStyles.header}>
              <View style={{ flex: 1 }}>
                <AppText
                  size={11}
                  weight="bold"
                  color={tc(MONO_GRAY_500)}
                  style={[styles.monoText, { letterSpacing: 1.2 }]}
                >
                  RIDE SUPPORT
                </AppText>
                <AppText
                  size={18}
                  weight="bold"
                  color={tc(MONO_INK)}
                  style={{ marginTop: 3 }}
                >
                  Report an issue
                </AppText>
              </View>

              <Pressable
                onPress={() => setReportOpen(false)}
                hitSlop={8}
                style={postModalStyles.closeBtn}
              >
                <Ionicons name="close" size={18} color={tc(MONO_INK)} />
              </Pressable>
            </View>

            <ScrollView
              style={sheetStyles.body}
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
            {trackingCode ? (
              <View style={postModalStyles.trackingPill}>
                <Ionicons
                  name="receipt-outline"
                  size={13}
                  color={tc(MONO_INK)}
                />
                <AppText
                  size={11.5}
                  weight="bold"
                  color={tc(MONO_INK)}
                  style={styles.monoText}
                >
                  {`#${trackingCode}`}
                </AppText>
              </View>
            ) : null}

            <View style={postModalStyles.reasonList}>
              {REPORT_REASONS.map((reason) => {
                const selected = selectedReason === reason;
                return (
                  <Pressable
                    key={reason}
                    onPress={() => setSelectedReason(reason)}
                    style={[
                      postModalStyles.reasonRow,
                      selected && postModalStyles.reasonRowSelected,
                    ]}
                  >
                    <AppText
                      size={13.5}
                      weight={selected ? "bold" : "regular"}
                      color={tc(MONO_INK)}
                      style={{ flex: 1 }}
                    >
                      {reason}
                    </AppText>
                    <Ionicons
                      name={selected ? "checkmark-circle" : "ellipse-outline"}
                      size={19}
                      color={tc(selected ? MONO_INK : MONO_GRAY_500)}
                    />
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={reportDetails}
              onChangeText={setReportDetails}
              placeholder="Tell us more (optional)..."
              placeholderTextColor={tc(MONO_GRAY_500)}
              multiline
              style={[
                postModalStyles.input,
                {
                  color: tc(MONO_INK),
                  borderColor: isDark ? "#FFFFFF45" : "#66666645",
                  backgroundColor: tbg(CARD_SURFACE),
                },
              ]}
            />
            </ScrollView>

            <Pressable
              onPress={handleSaveReport}
              disabled={submittingReport}
              style={[
                sheetStyles.btn,
                sheetStyles.btnDestructive,
                submittingReport && { opacity: 0.45 },
              ]}
            >
              <AppText size={15} weight="bold" color={tc("#FFFFFF")}>
                {submittingReport ? "Sending..." : "Submit report"}
              </AppText>
            </Pressable>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
      <PeerProfileSheet
        visible={showRiderProfile}
        rideId={rideId || null}
        fallbackName={riderDisplayName}
        fallbackAvatar={riderSource?.imageUrl || null}
        onClose={() => setShowRiderProfile(false)}
      />
    </View>
  );
}

const styles = themedSheet({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  map: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    position: "absolute",
    top: 0,
  },
  topScrim: { position: "absolute", top: 0, left: 0, right: 0, height: 140 },
  backBtn: {
    position: "absolute",
    top: Platform.OS === "ios" ? 54 : (StatusBar.currentHeight ?? 24) + 12,
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    zIndex: 10,
  },
  supportBtn: {
    position: "absolute",
    top: Platform.OS === "ios" ? 54 : (StatusBar.currentHeight ?? 24) + 12,
    right: 20,
    zIndex: 10,
  },
  pickupDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: INK,
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  dropoffDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: ACCENT,
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  riderMarker: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3,
    borderColor: ACCENT,
    overflow: "hidden",
    backgroundColor: "#FFF",
  },
  riderMarkerImg: { width: "100%", height: "100%" },
  bottomCard: {
    position: "absolute",
    bottom: 0,
    width: SCREEN_WIDTH,
    maxHeight: SCREEN_HEIGHT * 0.86,
    backgroundColor: CARD_BG,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: Platform.OS === "ios" ? 34 : 22,
  },
  dragHandle: {
    width: 40,
    height: 5,
    borderRadius: 2.5,
    alignSelf: "center",
    marginBottom: 16,
    backgroundColor: CARD_BORDER,
  },
  monoText: { fontFamily: MONO },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  headerRightRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  refreshIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: CARD_SURFACE,
    marginRight: 8,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  railWrap: { position: "relative", paddingTop: 2 },
  railTrackBox: {
    position: "absolute",
    top: 12,
    left: "12.5%",
    right: "12.5%",
    height: 3,
  },
  railTrack: { position: "absolute", left: 0, top: 0, height: 3, width: "100%", borderRadius: 2 },
  railRow: { flexDirection: "row", alignItems: "flex-start" },
  railItem: { flex: 1, alignItems: "center" },
  railNode: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  railNodeActive: {
    borderColor: ACCENT,
    borderWidth: 2,
  },
  railActiveCore: { width: 8, height: 8, borderRadius: 4, backgroundColor: ACCENT },
  railNow: { marginTop: 4, paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6 },
  centerBlock: { alignItems: "center", paddingVertical: 8, paddingBottom: 18 },
  radarWrap: {
    width: 90,
    height: 90,
    justifyContent: "center",
    alignItems: "center",
  },
  radarRing: {
    position: "absolute",
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
  },
  radarCore: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    marginTop: 18,
    backgroundColor: CARD_SURFACE,
  },
  iconCircleLg: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: CARD_SURFACE,
  },
  riderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
    backgroundColor: INK,
    padding: 16,
    borderRadius: 24,
    marginTop: 8,
  },
  riderAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: CARD_BORDER,
  },
  contactBtnRow: { flexDirection: "row", alignItems: "center" },
  contactCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ACCENT,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
  },
  contactCircleOutline: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: CARD_SURFACE,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    justifyContent: "center",
    alignItems: "center",
  },
  footerContainer: { marginTop: 14, paddingBottom: 0 },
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
});

const postModalStyles = themedSheet({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 12,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: MONO_LINE,
    backgroundColor: CARD_SURFACE,
    alignItems: "center",
    justifyContent: "center",
  },
  starsCard: {
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MONO_LINE,
    backgroundColor: CARD_SURFACE,
    marginTop: 18,
  },
  starsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  starBtn: {
    padding: 4,
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
    marginBottom: 14,
  },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MONO_LINE,
    backgroundColor: CARD_SURFACE,
  },
  tagChipActive: {
    backgroundColor: MONO_INK,
    borderColor: MONO_INK,
  },
  trackingPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MONO_LINE,
    backgroundColor: CARD_SURFACE,
    marginTop: 12,
  },
  reasonList: {
    marginTop: 14,
    marginBottom: 12,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: MONO_LINE,
    backgroundColor: CARD_SURFACE,
    marginBottom: 8,
    gap: 10,
  },
  reasonRowSelected: {
    borderColor: MONO_INK,
    backgroundColor: CARD_SURFACE_STRONG,
  },
  input: {
    minHeight: 84,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    textAlignVertical: "top",
    marginBottom: 16,
  },
});

// Monochrome receipt card — black / white / gray only, deliberately kept
// separate from the app's normal red-accented styles.
const monoReceipt = themedSheet({
  summaryContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    marginVertical: 12,
    overflow: "hidden",
    position: "relative",
  },
  ticketNotchLeft: {
    position: "absolute",
    left: -10,
    top: 48,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PAGE_BG,
    zIndex: 10,
  },
  ticketNotchRight: {
    position: "absolute",
    right: -10,
    top: 48,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PAGE_BG,
    zIndex: 10,
  },
  receiptHeader: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dashedRule: {
    borderWidth: 1,
    borderColor: MONO_LINE,
    borderStyle: "dashed",
    marginHorizontal: 20,
  },
  addressRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 14,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: MONO_GRAY_100,
  },
  iconCircleOutline: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: MONO_LINE,
  },
  itemsSection: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: MONO_GRAY_50,
  },
  postRideBody: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 8,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 14,
  },
  actionRowDivider: {
    borderBottomWidth: 1,
    borderColor: MONO_LINE,
    borderStyle: "dashed",
  },
  actionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: CARD_SURFACE,
    borderWidth: 1,
    borderColor: MONO_LINE,
  },
  monoText: { fontFamily: MONO },
});

// Parcel photos (rider's pickup photos) — strip + full-screen viewer.
const photoStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16 },
  stack: { flexDirection: "row", alignItems: "center" },
  stackThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 2,
  },
  thumb: { width: "100%", height: "100%" },
  viewer: { flex: 1, backgroundColor: "rgba(0,0,0,0.94)" },
  page: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT, alignItems: "center", justifyContent: "center" },
  full: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.78 },
  viewerClose: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : (StatusBar.currentHeight ?? 24) + 12,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  viewerHint: { position: "absolute", bottom: 48, alignSelf: "center", opacity: 0.8 },
});

const pinStyles = themedSheet({
  shareChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  digits: { flexDirection: "row", justifyContent: "center", gap: 10 },
  secretNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  digitBox: {
    width: 52,
    height: 60,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1.5,
  },
});
