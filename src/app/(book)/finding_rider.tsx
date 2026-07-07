import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Platform,
  StatusBar,
  Dimensions,
  Animated,
  Image,
  Linking,
  Alert,
  ScrollView,
  RefreshControl,
} from "react-native";
import { useDispatch } from "react-redux";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { AppText } from "@/components/texts/AppText";
import { AppDispatch } from "@/api/store";
import { cancelRide, getRideById } from "@/api/Rides/Rides";
import { GOOGLE_DIRECTIONS_API_KEY, formatName } from "@/helpers/routeHelper";
import { useSocket } from "@/contexts/SocketContext";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

// ---------------------------------------------------------------------------
// Design tokens
// ---------------------------------------------------------------------------
const INK = "#17140F";
const ACCENT = "#FF0000";
const ACCENT_DIM = "#FF000008";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const PAGE_BG = "#F4F4F4";

const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };
const SEARCH_TIMEOUT_SECONDS = 60 * 3;

const DEFAULT_RIDER_IMAGE = require("../../../assets/images/rider.png");

const CARD_BG = "#FFFFFF";
const CARD_SURFACE = "rgba(23,20,15,0.04)";
const CARD_SURFACE_STRONG = "rgba(23,20,15,0.07)";
const CARD_BORDER = "rgba(23,20,15,0.08)";
const CARD_TEXT = INK;
const CARD_MUTED = "rgba(23,20,15,0.5)";
const SUCCESS = "#16A34A";
const SUCCESS_DIM = "rgba(22,163,74,0.10)";
const DANGER = "#B3261E";
const DANGER_DIM = "rgba(179,38,30,0.1)";

// Black-and-white palette used exclusively inside the delivery-details card.
const MONO_INK = "#111111";
const MONO_GRAY_500 = "#6B6B6B";
const MONO_GRAY_100 = "#EDEDED";
const MONO_GRAY_50 = "#F7F7F7";
const MONO_LINE = "#DADADA";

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
  label: string
): Promise<LatLng[] | null> {
  try {
    const url =
      `https://maps.googleapis.com/maps/api/directions/json` +
      `?origin=${origin.latitude},${origin.longitude}` +
      `&destination=${destination.latitude},${destination.longitude}` +
      `&mode=driving&key=${GOOGLE_DIRECTIONS_API_KEY}`;

    const res = await fetch(url);
    const json = await res.json();

    if (json.status === "OK" && json.routes?.length) {
      return decodePolyline(json.routes[0].overview_polyline.points);
    }

    console.warn(
      `[fetchRoadRoute:${label}] Directions API returned "${json.status}", falling back to straight line`
    );
    return null;
  } catch (error) {
    console.warn(
      `[fetchRoadRoute:${label}] Directions API failed, falling back to straight line:`,
      error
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
    typeof width === "number" ? width : 200
  );

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1100,
        useNativeDriver: true,
      })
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
          backgroundColor: MONO_GRAY_100,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={[StyleSheet.absoluteFillObject, { transform: [{ translateX }] }]}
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
          <View style={styles.railDotWrap}>
            <ShimmerBlock width={9} height={9} borderRadius={4.5} />
            {i < 3 && (
              <View style={{ flex: 1, marginHorizontal: 4 }}>
                <ShimmerBlock width={"100%"} height={1.5} borderRadius={1} />
              </View>
            )}
          </View>
          <ShimmerBlock
            width={44}
            height={9}
            borderRadius={3}
            style={{ marginTop: 8 }}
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
              borderColor: color,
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
      <View style={[styles.radarCore, { backgroundColor: color }]}>
        <Ionicons name="search" size={22} color="#FFF" />
      </View>
    </View>
  );
};

const PhaseRail = ({ phase }: { phase: Phase }) => {
  const stepIndex =
    phase === "pairing"
      ? 0
      : phase === "accepted"
      ? 1
      : phase === "started"
      ? 2
      : phase === "completed"
      ? 3
      : 0;
  const labels = ["Requested", "Assigned", "In transit", "Delivered"];

  return (
    <View style={styles.railRow}>
      {labels.map((label, i) => {
        const active = i === stepIndex;
        const done = i < stepIndex;
        return (
          <View key={label} style={styles.railItem}>
            <View style={styles.railDotWrap}>
              <View
                style={[
                  styles.railDot,
                  (done || active) && styles.railDotFilled,
                  active && styles.railDotActive,
                ]}
              />
              {i < labels.length - 1 && (
                <View
                  style={[styles.railLine, done && styles.railLineFilled]}
                />
              )}
            </View>
            <AppText
              size={10}
              weight={active ? "bold" : "regular"}
              color={active ? CARD_TEXT : CARD_MUTED}
              style={{ marginTop: 6, textAlign: "center" }}
            >
              {label}
            </AppText>
          </View>
        );
      })}
    </View>
  );
};

export default function FindingRider() {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const params = useLocalSearchParams();
  const rideId = params.ride_id as string;
  const useSocketHere = params?.useSocketHere;
  const { socket } = useSocket();
  const shouldConnectSocket = useSocketHere === "YES";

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

  // Bottom modal state for the "cancel denied" socket event.
  const [showErrorModal, setShowErrorModal] = useState<boolean>(false);
  const [modalErrorMessage, setModalErrorMessage] = useState<string>("");

  // ---- The five explicit, mutually-exclusive state booleans ----
  const [isPairing, setIsPairing] = useState<boolean>(true);
  const [isAccepted, setIsAccepted] = useState<boolean>(false);
  const [isStarted, setIsStarted] = useState<boolean>(false);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const [isCancelled, setIsCancelled] = useState<boolean>(false);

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
    {}
  );

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const phaseRef = useRef<Phase>(phase);

  // Crossfade whenever the derived phase actually changes.
  useEffect(() => {
    if (phaseRef.current === phase) return;
    phaseRef.current = phase;
    Animated.sequence([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start();
    });
  }, [phase, fadeAnim]);

  // Spin loop for the refresh icon — only runs while refreshing is true.
  useEffect(() => {
    if (refreshing) {
      const loop = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 700,
          easing: undefined,
          useNativeDriver: true,
        })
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
      riderSource?.lastName ?? "rider"
    )}`;

  // ---- Shared fetch — used by the initial focus-effect load, pull-to-
  // refresh, AND the manual refresh icon. Sets rideDetails, seeds the
  // accepted rider if one is already attached, and resolves the five
  // booleans straight from the ride document via resolveFlagsFromRideDoc.
  // `silent` is used for manual refreshes so we don't yank the skeleton
  // back over content that's already on screen.
  const fetchRideData = useCallback(
    ({ silent = false }: { silent?: boolean } = {}) => {
      if (!rideId) return Promise.resolve();

      if (!silent) setInitialLoading(true);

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
          console.error("[FindingRider] Error fetching ride:", error)
        )
        .finally(() => {
          if (!silent) setInitialLoading(false);
        });
    },
    [rideId, setRideFlags, dispatch]
  );

  // ---- Initial REST fetch — runs on focus ----
  useFocusEffect(
    useCallback(() => {
      fetchRideData();
      return () => {
        // Cleanup logic (if any) goes here
      };
    }, [fetchRideData])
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

    // FIX: the backend emits `rideBooked` with a FLAT envelope like
    // `{ ride, rider, startRide: true, endRide: true, cancelRide: true, ... }`.
    // The nested, correctly-shaped ride document (with
    // `endRide.isEnded` / `startRide.isStarted` / `cancelRide.isCancelled`)
    // lives at `data.ride`, NOT at the top level of `data` itself.
    //
    // The previous code called `resolveFlagsFromRideDoc(data)` — passing the
    // flat envelope instead of `data.ride`. Because `data.endRide` /
    // `data.cancelRide` are plain booleans on several events (`startRide`,
    // `endRide`, `cancelRide`), reading `.isEnded` / `.isCancelled` off of a
    // boolean silently evaluates to `undefined`, so `resolveFlagsFromRideDoc`
    // always fell through to "still pairing" and the UI never advanced past
    // whatever phase it was already in — until the next full REST refresh
    // happened to reconcile it via `fetchRideData`, which does pass the real
    // ride document.
    const onRideBooked = (data: any) => {
      if (data?.ride) setRideDetails(data.ride);

      const flags = resolveFlagsFromRideDoc(data?.ride);
      if ((flags.accepted || flags.started || flags.completed) && data?.rider) {
        setAcceptedRider(data.rider);
      }
      if (flags.cancelled) {
        setAcceptedRider(null);
      }

      // `rejoin_ride` also sends `closestRiders` for the pairing copy —
      // pick it up if present so "Matching with N riders nearby" is accurate.
      if (Array.isArray(data?.closestRiders)) {
        setNearbyCount(data.closestRiders.length);
      }

      setRideFlags(flags);
      setInitialLoading(false);
    };

    const onCancelDenied = (data: any) => {
      setModalErrorMessage(
        data?.message ||
          "This ride has already been accepted and can no longer be cancelled from here."
      );
      setShowErrorModal(true);
    };

    socket.on("joinedRide", onJoinedRide);
    socket.on("rideBooked", onRideBooked);
    socket.on("cancelRideDenied", onCancelDenied);

    return () => {
      socket.off("joinedRide", onJoinedRide);
      socket.off("rideBooked", onRideBooked);
      socket.off("cancelRideDenied", onCancelDenied);
    };
  }, [socket, rideId, setRideFlags]);

  // ---- Real road-following routes ----
  const routeKey = useMemo(() => {
    const round = (n: number) => Math.round(n * 10000) / 10000;
    const dropKey = dropoffs
      .map(
        (d: any) => `${round(d.deliveryLatitude)},${round(d.deliveryLongitude)}`
      )
      .join("|");
    const riderKey = riderLoc
      ? `${round(riderLoc.latitude)},${round(riderLoc.longitude)}`
      : "";
    return `${round(pickup.latitude)},${round(
      pickup.longitude
    )}__${dropKey}__${riderKey}`;
  }, [pickup.latitude, pickup.longitude, dropoffs, riderLoc]);

  useEffect(() => {
    let cancelled = false;

    const loadRoutes = async () => {
      const entries: [string, LatLng[]][] = [];

      for (let i = 0; i < dropoffs.length; i++) {
        const dest = {
          latitude: dropoffs[i].deliveryLatitude,
          longitude: dropoffs[i].deliveryLongitude,
        };
        const key = `pickup-drop-${i}`;
        const road = await fetchRoadRoute(pickup, dest, key);
        entries.push([key, road ?? [pickup, dest]]);
      }

      if (riderLoc) {
        const road = await fetchRoadRoute(riderLoc, pickup, "rider-pickup");
        entries.push(["rider-pickup", road ?? [riderLoc, pickup]]);
      }

      if (!cancelled) {
        setRouteSegments((prev) => ({
          ...prev,
          ...Object.fromEntries(entries),
        }));
      }
    };

    loadRoutes();
    return () => {
      cancelled = true;
    };
  }, [routeKey]);

  const secondsLeft = Math.max(SEARCH_TIMEOUT_SECONDS - secondsElapsed, 0);
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  // ---- Contact helpers ----
  const callNumber = (phoneNumber: string | undefined, who: string) => {
    if (!phoneNumber) {
      Alert.alert(
        "No phone number",
        `${who}'s phone number isn't available yet.`
      );
      return;
    }
    Linking.openURL(`tel:${phoneNumber}`).catch((error) =>
      console.error(`[FindingRider] failed to open dialer for ${who}:`, error)
    );
  };

  // "Message" routes into the in-app messaging screen, carrying the ride id
  // plus the rider's own identifying fields so the chat screen knows
  // exactly who it's talking to.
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

  const handleCallRider = () => callNumber(riderSource?.phoneNumber, "Rider");

  // Pay row — shows the ride total, and on tap routes to the payment
  // web-view, passing the ride id so the webview knows which ride/invoice
  // to charge for.
  const handlePay = () => {
    if (!rideId) {
      Alert.alert("Error", "Ride ID is missing");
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

  // The ONLY place a ride can be cancelled from. Client-side guarded to
  // isPairing, and the backend guards it again independently — so even a
  // stale button press or a race with an in-flight acceptance can't sneak
  // a cancellation through.
  const handleCancel = () => {
    if (!isPairing) {
      Alert.alert(
        "Can't cancel",
        "This ride has already been accepted by a rider and can no longer be cancelled."
      );
      return;
    }

    Alert.alert(
      "Cancel ride?",
      "Are you sure you want to cancel this ride request?",
      [
        { text: "Keep searching", style: "cancel" },
        {
          text: "Yes, cancel",
          style: "destructive",
          onPress: () => {
            if (!isPairing) {
              Alert.alert(
                "Can't cancel",
                "This ride has already been accepted by a rider and can no longer be cancelled."
              );
              return;
            }

            if (socket && rideId) {
              socket.emit("cancelRide", { rideId });
            }

            dispatch(cancelRide(rideId) as any)
              .then((response: any) => {
                if (response?.payload?.success === true) {
                  router.replace("/(tabs)/home");
                } else {
                  Alert.alert(
                    "Couldn't cancel",
                    "Please try again in a moment."
                  );
                }
              })
              .catch((error: any) => {
                console.error("[FindingRider] Error cancelling ride:", error);
                Alert.alert("Couldn't cancel", "Please try again in a moment.");
              });
          },
        },
      ]
    );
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
      Alert.alert("Error", "Ride ID is missing");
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

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        translucent
        backgroundColor="transparent"
      />

      <MapView
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        region={region}
        customMapStyle={LIGHT_MAP_STYLE}
      >
        <Marker coordinate={pickup} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={styles.pickupDot}>
            <Ionicons name="navigate" color="#FFF" size={13} />
          </View>
        </Marker>

        {dropoffs.map((dropoff: any, index: number) => (
          <Marker
            key={dropoff.id || index}
            coordinate={{
              latitude: dropoff.deliveryLatitude,
              longitude: dropoff.deliveryLongitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.dropoffDot}>
              <Ionicons name="location" color="#FFF" size={14} />
            </View>
          </Marker>
        ))}

        {riderLoc && (
          <Marker coordinate={riderLoc} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.riderMarker}>
              <Image source={riderImageSource} style={styles.riderMarkerImg} />
            </View>
          </Marker>
        )}

        {dropoffs.map((dropoff: any, index: number) => {
          const key = `pickup-drop-${index}`;
          const coords = routeSegments[key] ?? [
            pickup,
            {
              latitude: dropoff.deliveryLatitude,
              longitude: dropoff.deliveryLongitude,
            },
          ];
          return (
            <Polyline
              key={key}
              coordinates={coords}
              strokeColor={ACCENT}
              strokeWidth={4}
              lineCap="round"
              lineJoin="round"
            />
          );
        })}

        {riderLoc && (
          <Polyline
            coordinates={routeSegments["rider-pickup"] ?? [riderLoc, pickup]}
            strokeColor={INK}
            strokeWidth={4}
            lineCap="round"
            lineJoin="round"
          />
        )}
      </MapView>

      <LinearGradient
        colors={["rgba(0,0,0,0.14)", "rgba(0,0,0,0)"]}
        style={styles.topScrim}
        pointerEvents="none"
      />

      <TouchableOpacity
        activeOpacity={0.8}
        style={styles.backBtn}
        onPress={() => router.back()}
      >
        <Ionicons name="arrow-back" color={INK} size={20} />
      </TouchableOpacity>

      <Animated.View
        style={[
          styles.bottomCard,
          { opacity: fadeAnim, backgroundColor: "#f4f4f4" },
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
                  <AppText size={16} weight="regular" color={CARD_MUTED}>
                    Amount
                  </AppText>
                  <AppText
                    size={15}
                    weight="bold"
                    color={CARD_TEXT}
                    style={[styles.monoText, { marginTop: 2 }]}
                  >
                    <AppText size={32} weight="bold" color={CARD_TEXT}>
                      ₦{totalAmount.toLocaleString()}
                    </AppText>
                  </AppText>
                </View>

                <View style={styles.headerRightRow}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={onRefresh}
                    disabled={refreshing}
                    style={styles.refreshIconBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Animated.View style={{ transform: [{ rotate: spin }] }}>
                      <Ionicons name="refresh" size={16} color={CARD_TEXT} />
                    </Animated.View>
                  </TouchableOpacity>

                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: statusStyle.bg },
                    ]}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: statusStyle.fg },
                      ]}
                    />
                    <AppText
                      size={11}
                      weight="bold"
                      color={statusStyle.fg}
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
                  tintColor={ACCENT}
                  colors={[ACCENT]}
                />
              }
            >
              <AppText size={13} color={CARD_MUTED} style={{ marginTop: 6 }}>
                {PHASE_DESCRIPTION[phase]}
              </AppText>
              {(isPairing || isAccepted || isStarted || isCompleted) && (
                <View style={{ marginTop: 18, marginBottom: 6 }}>
                  <PhaseRail phase={phase} />
                </View>
              )}

              {phase === "pairing" && (
                <View style={styles.centerBlock}>
                  <RadarPulse color={ACCENT} />
                  <AppText
                    size={17}
                    weight="bold"
                    color={CARD_TEXT}
                    style={{ marginTop: 18 }}
                  >
                    Finding you a rider...
                  </AppText>
                  <AppText
                    size={13}
                    color={CARD_MUTED}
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
                      color={CARD_MUTED}
                    />
                    <AppText
                      size={13}
                      weight="bold"
                      color={CARD_MUTED}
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
                      color={CARD_MUTED}
                    />
                  </View>
                  <AppText
                    size={17}
                    weight="bold"
                    color={CARD_TEXT}
                    style={{ marginTop: 14 }}
                  >
                    No riders available right now
                  </AppText>
                  <AppText
                    size={13}
                    color={CARD_MUTED}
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
                      { backgroundColor: DANGER_DIM },
                    ]}
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={30}
                      color={DANGER}
                    />
                  </View>
                  <AppText
                    size={17}
                    weight="bold"
                    color={CARD_TEXT}
                    style={{ marginTop: 14 }}
                  >
                    Ride cancelled
                  </AppText>
                  <AppText
                    size={13}
                    color={CARD_MUTED}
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
                      { backgroundColor: SUCCESS_DIM },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={30}
                      color={SUCCESS}
                    />
                  </View>
                  <AppText
                    size={17}
                    weight="bold"
                    color={CARD_TEXT}
                    style={{ marginTop: 14 }}
                  >
                    Delivered
                  </AppText>
                  <AppText
                    size={13}
                    color={CARD_MUTED}
                    style={{ marginTop: 4, textAlign: "center" }}
                  >
                    Your delivery has been completed successfully.
                  </AppText>
                </View>
              )}

              {showRiderCard && (
                <View>
                  <View style={styles.riderRow}>
                    <Image
                      source={riderImageSource}
                      style={styles.riderAvatar}
                    />
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <AppText size={17} weight="bold" color={"#fff"}>
                        {riderDisplayName}
                      </AppText>
                      {riderSource?.plateNumber && (
                        <View style={{ marginTop: 2 }}>
                          <AppText
                            size={12}
                            weight="bold"
                            color={"#fff"}
                            style={styles.monoText}
                          >
                            {riderSource.plateNumber}
                          </AppText>
                        </View>
                      )}
                    </View>

                    <View style={styles.contactBtnRow}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={handleMessageRider}
                        style={[
                          styles.contactCircleOutline,
                          { backgroundColor: "#ffffff12" },
                        ]}
                      >
                        <Ionicons
                          name="chatbubble-ellipses"
                          size={17}
                          color={"#fff"}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={handleCallRider}
                        style={styles.contactCircle}
                      >
                        <Ionicons name="call" size={17} color="#FFF" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Delivery details — strictly black / white / gray. No
                      accent color anywhere in this card, by design. */}
                  <View style={monoReceipt.summaryContainer}>
                    <View style={monoReceipt.ticketNotchLeft} />
                    <View style={monoReceipt.ticketNotchRight} />

                    <View style={monoReceipt.receiptHeader}>
                      <AppText
                        size={13}
                        weight="bold"
                        color={MONO_INK}
                        style={[monoReceipt.monoText, { letterSpacing: 1.5 }]}
                      >
                        DELIVERY DETAILS
                      </AppText>
                      <Ionicons
                        name="receipt-outline"
                        size={22}
                        color={MONO_INK}
                      />
                    </View>

                    <View style={monoReceipt.dashedRule} />

                    <View style={monoReceipt.addressRow}>
                      <View style={monoReceipt.iconCircle}>
                        <Ionicons name="location" color={MONO_INK} size={16} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText
                          size={10}
                          weight="bold"
                          color={MONO_GRAY_500}
                          style={[monoReceipt.monoText, { letterSpacing: 0.8 }]}
                        >
                          PICKUP
                        </AppText>
                        <AppText
                          size={14}
                          weight="bold"
                          color={MONO_INK}
                          numberOfLines={2}
                        >
                          {pickupData.pickupAddress || "Port Harcourt, Rivers"}
                        </AppText>
                      </View>
                    </View>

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
                            color={MONO_INK}
                            size={16}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <AppText
                            size={10}
                            weight="bold"
                            color={MONO_GRAY_500}
                            style={[
                              monoReceipt.monoText,
                              { letterSpacing: 0.8 },
                            ]}
                          >
                            DROPOFF {dropoffs.length > 1 ? `#${index + 1}` : ""}
                          </AppText>
                          <AppText
                            size={14}
                            weight="bold"
                            color={MONO_INK}
                            numberOfLines={2}
                          >
                            {dropoff.deliveryAddress}
                          </AppText>
                          <AppText
                            size={13}
                            color={MONO_GRAY_500}
                            style={{ marginTop: 2 }}
                          >
                            {dropoff.receiverName} •{" "}
                            {dropoff.receiverPhoneNumber}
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
                            color={MONO_GRAY_500}
                            style={[
                              monoReceipt.monoText,
                              { letterSpacing: 1.2, marginBottom: 10 },
                            ]}
                          >
                            ITEMS
                          </AppText>

                          {itemsList.map((item: any, idx: number) => (
                            <View key={idx} style={monoReceipt.itemRow}>
                              <AppText size={14} color={MONO_INK}>
                                • {item.itemName}
                              </AppText>
                              {item.quantity && (
                                <AppText
                                  size={13}
                                  color={MONO_GRAY_500}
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
                        color={MONO_GRAY_500}
                        style={[monoReceipt.monoText, { letterSpacing: 0.5 }]}
                      >
                        TOTAL
                      </AppText>
                      <AppText
                        size={19}
                        weight="bold"
                        color={MONO_INK}
                        style={monoReceipt.monoText}
                      >
                        ₦{totalAmount.toLocaleString()}
                      </AppText>
                    </View>
                  </View>
                </View>
              )}
            </ScrollView>

            {primaryCta && (
              <View style={styles.footerContainer}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={primaryCta.onPress}
                  style={{ borderRadius: RADIUS.pill, overflow: "hidden" }}
                >
                  <View style={[styles.ctaBar, { backgroundColor: INK }]}>
                    <View
                      style={[styles.ctaCircle, { backgroundColor: ACCENT }]}
                    >
                      <Ionicons
                        name={primaryCta.icon}
                        size={17}
                        color="#FFFFFF"
                      />
                    </View>
                    <AppText
                      size={15}
                      weight="bold"
                      color="#FFFFFF"
                      style={{ flex: 1, marginLeft: 14 }}
                    >
                      {primaryCta.label}
                    </AppText>
                    <View style={styles.ctaCircleOutline}>
                      <Ionicons name="arrow-forward" size={16} color={INK} />
                    </View>
                  </View>
                </TouchableOpacity>

                {phase === "timeout" && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={handleCancel}
                    style={{ alignSelf: "center", marginTop: 14 }}
                  >
                    <AppText size={14} weight="bold" color={CARD_MUTED}>
                      Cancel ride
                    </AppText>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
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
    top: Platform.OS === "ios" ? 54 : 36,
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 5,
  },
  riderMarker: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3,
    borderColor: ACCENT,
    overflow: "hidden",
    backgroundColor: "#FFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 5,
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
  railRow: { flexDirection: "row", alignItems: "flex-start" },
  railItem: { flex: 1, alignItems: "center" },
  railDotWrap: { flexDirection: "row", alignItems: "center", width: "100%" },
  railDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: CARD_SURFACE_STRONG,
    borderWidth: 1.5,
    borderColor: CARD_BORDER,
  },
  railDotFilled: { backgroundColor: INK, borderColor: INK },
  railDotActive: { backgroundColor: ACCENT, borderColor: ACCENT },
  railLine: {
    flex: 1,
    height: 1.5,
    backgroundColor: CARD_BORDER,
    marginHorizontal: 4,
  },
  railLineFilled: { backgroundColor: INK },
  centerBlock: { alignItems: "center", paddingVertical: 10, paddingBottom: 32 },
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
    marginBottom: 18,
    backgroundColor: INK,
    padding: 16,
    borderRadius: 32,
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

// Monochrome receipt card — black / white / gray only, deliberately kept
// separate from the app's normal red-accented styles.
const monoReceipt = StyleSheet.create({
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
  monoText: { fontFamily: MONO },
});
