import { FadeInUp } from "@/theme/animations";
import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { showAlert } from "@/components/modals/AppAlert";
import { TrackingCode, trackingCodeOf } from "@/components/ui/TrackingCode";
import { themedSheet, tc, tbg, tbd } from "@/theme/themedSheet";
// app/ride-history.tsx
import { useState, useEffect, useRef, useCallback } from "react";
import {
  StyleSheet,
  View,
  FlatList,
  Pressable,
  RefreshControl,
  Animated,
  Platform,
  TouchableOpacity,
} from "react-native";
import { useAppDispatch } from "@/store/hooks";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { BaseUrl } from "@/config/env";
import {
  getRidesForCustomer,
  calculateTotalDistancePrice,
} from "@/store/slices/rides";

/**
 * Same WAYBILL identity as choose_an_option: ink + one beacon-orange
 * accent, monospace for anything ticket-like (dates, amounts, totals,
 * status), everything else quiet. This screen was already reaching for a
 * receipt metaphor (notches, dashed rules) — this pass corrects the accent
 * to match the rest of the app and finishes the paper motif properly.
 */
const INK = "#111111";
const ACCENT = "#FF0000"; // beacon-orange, matched to the rest of the app
const ACCENT_DIM = "rgba(255,0,0,0.031)";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const PAGE_BG = "#FFFFFF"; // warm kraft tone instead of flat grey

const RIDES_CACHE_KEY = "@pickars_ride_history_cache";

const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  ongoing: { bg: ACCENT, fg: "#FFFFFF" }, // happening right now — the one solid fill
  arriving: { bg: ACCENT_DIM, fg: ACCENT },
  finished: { bg: "rgba(23,20,15,0.07)", fg: INK },
  cancelled: { bg: "rgba(255,0,0,0.1)", fg: "#FF0000" },
};

const FILTER_OPTIONS = [
  "all",
  "arriving",
  "ongoing",
  "finished",
  "cancelled",
] as const;
type FilterType = (typeof FILTER_OPTIONS)[number];

const EMPTY_STATE_COPY: Record<FilterType, { icon: any; label: string }> = {
  all: { icon: "receipt-outline", label: "No rides yet" },
  arriving: {
    icon: "time-outline",
    label: "No items available for that toggle",
  },
  ongoing: {
    icon: "navigate-outline",
    label: "No items available for that toggle",
  },
  finished: {
    icon: "checkmark-done-outline",
    label: "No items available for that toggle",
  },
  cancelled: {
    icon: "close-circle-outline",
    label: "No items available for that toggle",
  },
};

export default function RideHistory() {
  const { theme } = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();

  const [ridesByMonth, setRidesByMonth] = useState<Map<string, any[]>>(
    new Map()
  );
  const [filter, setFilter] = useState<FilterType>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Mirrors the same dispatcher-active check used on the Pickars home
  // screen — gates the "Send Again" rebook action here too, since rebooking
  // shouldn't be possible while dispatch is inactive.
  const [isDispatcherActive, setIsDispatcherActive] = useState<boolean>(false);

  const fetchDispatcherStatus = useCallback(async () => {
    const targetUrl = `${BaseUrl}/api/v1/notification/what-is-the-status`;
    console.log(
      "🔍 [Dispatcher Status] Attempting to fetch status from:",
      targetUrl
    );

    try {
      const res = await axios.get(targetUrl);
      console.log("📥 [Dispatcher Status] Raw Axios response received:", res);
      console.log("📦 [Dispatcher Status] Response data payload:", res?.data);

      const isActive = res?.data?.active;
      console.log(
        "💡 [Dispatcher Status] Parsed active status value:",
        isActive,
        typeof isActive
      );

      if (typeof isActive === "boolean") {
        setIsDispatcherActive(isActive);
        console.log(
          "✅ [Dispatcher Status] Successfully updated state `isDispatcherActive` to:",
          isActive
        );
      } else {
        console.warn(
          "⚠️ [Dispatcher Status] Response 'active' field is not a boolean:",
          isActive
        );
      }
    } catch (error: any) {
      console.error(
        "❌ [Dispatcher Status] Failed to fetch dispatcher status error object:",
        error
      );
      console.warn("⚠️ [Dispatcher Status] Error message:", error?.message);
      if (error?.response) {
        console.error(
          "🌐 [Dispatcher Status] Server responded with error status:",
          error.response.status
        );
        console.error(
          "📄 [Dispatcher Status] Error response data:",
          error.response.data
        );
      }
      setIsDispatcherActive(false); // Default to inactive/disabled on error for safety
      console.log(
        "🔒 [Dispatcher Status] Defaulted `isDispatcherActive` to `false` for safety."
      );
    }
  }, []);

  // Dedicated effect for isDispatcherActive.
  useEffect(() => {
    fetchDispatcherStatus();
  }, [fetchDispatcherStatus]);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const Shimmer = ({ style }: { style: any }) => {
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
    const opacity = shimmerAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.3, 0.7],
    });
    return (
      <Animated.View style={[style, { opacity, backgroundColor: tbg("#E0E0E0") }]} />
    );
  };

  const getStatus = (ride: any) => {
    if (ride.cancelRide?.isCancelled)
      return { status: "cancelled", label: "Cancelled" };
    if (ride.endRide?.isEnded) return { status: "finished", label: "Finished" };
    if (ride.startRide?.isStarted)
      return { status: "ongoing", label: "Ongoing" };
    return { status: "arriving", label: "Arriving" };
  };

  const processRides = (ridesArray: any[] = []) => {
    console.log(
      "🧾 [RideHistory] processRides called with",
      ridesArray.length,
      "rides"
    );
    const map = new Map<string, any[]>();

    ridesArray.forEach((ride) => {
      const date = new Date(ride.createdAt);
      const monthYear = date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
      });

      const statusInfo = getStatus(ride);

      // CRITICAL: Display first delivery dropoff location first as requested
      const primaryAddress =
        ride.deliveryDropoff?.[0]?.dropoffAddress ||
        ride.pickup?.pickupAddress ||
        "Unknown location";

      const pickupCount = Array.isArray(ride.pickups) && ride.pickups.length ? ride.pickups.length : 1;
      const dropCount = ride.deliveryDropoff?.length || 0;
      const stopsLabel =
        ride.deliveryMode === "multi_pickup" && pickupCount > 1
          ? `${pickupCount} pickups → 1 drop-off`
          : dropCount > 1
            ? `1 pickup → ${dropCount} drop-offs`
            : "";

      const processedRide = {
        id: ride._id,
        stopsLabel,
        trackingId: ride.trackingId,
        trackingCode: trackingCodeOf(ride),
        address: primaryAddress,
        price: ride.totalPrice || 0,
        date: ride.createdAt,
        isCancelled: ride.cancelRide?.isCancelled,
        ...statusInfo,
        fullRide: ride,
      };

      if (!map.has(monthYear)) map.set(monthYear, []);
      map.get(monthYear)!.push(processedRide);
    });

    setRidesByMonth(map);
    console.log("✅ [RideHistory] ridesByMonth updated. Groups:", map.size);

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  };

  // ---------- AsyncStorage helpers ----------
  const saveRidesToCache = async (rides: any[]) => {
    try {
      const payload = JSON.stringify(rides);
      await AsyncStorage.setItem(RIDES_CACHE_KEY, payload);
      console.log(
        "💾 [RideHistory] Saved",
        rides.length,
        "rides to AsyncStorage (key:",
        RIDES_CACHE_KEY,
        ")"
      );
    } catch (err) {
      console.error(
        "❌ [RideHistory] Failed to save rides to AsyncStorage:",
        err
      );
    }
  };

  const loadRidesFromCache = async (): Promise<any[] | null> => {
    try {
      console.log("📂 [RideHistory] Reading rides from AsyncStorage...");
      const raw = await AsyncStorage.getItem(RIDES_CACHE_KEY);
      if (!raw) {
        console.log("📭 [RideHistory] No cached rides found");
        return null;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        console.warn("⚠️ [RideHistory] Cached data is not an array, ignoring");
        return null;
      }
      console.log(
        "✅ [RideHistory] Loaded",
        parsed.length,
        "rides from AsyncStorage"
      );
      return parsed;
    } catch (err) {
      console.error(
        "❌ [RideHistory] Failed to load rides from AsyncStorage:",
        err
      );
      return null;
    }
  };

  // ---------- Network fetch (silent update) ----------
  const fetchRidesFromEndpoint = async (isRefresh = false) => {
    try {
      console.log(
        "🌐 [RideHistory] Fetching rides from endpoint... isRefresh:",
        isRefresh
      );
      const response = await dispatch(getRidesForCustomer()).unwrap();
      console.log("📥 [RideHistory] Endpoint raw response:", response);

      const ridesData = response?.rides || response || [];
      console.log(
        "📦 [RideHistory] Extracted ridesData length:",
        Array.isArray(ridesData) ? ridesData.length : "not-array"
      );

      const sortedRides = [...ridesData].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      console.log(
        "↕️ [RideHistory] Sorted rides (newest first). Count:",
        sortedRides.length
      );

      // Always process + cache the fresh data
      processRides(sortedRides);
      await saveRidesToCache(sortedRides);

      console.log("✅ [RideHistory] Endpoint data applied + cached");
    } catch (error) {
      // An empty history is not a failure. Older servers answer 404 with
      // "No rides found for this customer", which landed here and left the
      // screen showing cached rides that no longer exist — so treat it as the
      // empty list it is, and clear the cache with it.
      const message =
        typeof error === "string" ? error : (error as any)?.message ?? "";
      if (/no rides found/i.test(message)) {
        console.log("📭 [RideHistory] Customer has no rides — showing empty state");
        processRides([]);
        await saveRidesToCache([]);
      } else {
        // A real failure (offline, 500). Keep whatever is on screen: stale
        // rides beat a blank screen, and the next focus or pull retries.
        console.warn(
          "⚠️ [RideHistory] Could not refresh rides, keeping cached view:",
          message || error
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      console.log(
        "🏁 [RideHistory] fetchRidesFromEndpoint finished. loading=false, refreshing=false"
      );
    }
  };

  // ---------- Main load strategy ----------
  // 1. Show cache immediately (if any)
  // 2. Then silently refresh from endpoint
  const loadRides = useCallback(async (isRefresh = false) => {
    console.log("🚀 [RideHistory] loadRides started. isRefresh:", isRefresh);

    if (isRefresh) {
      setRefreshing(true);
      // On pull-to-refresh we still show existing data while fetching
      await fetchRidesFromEndpoint(true);
      return;
    }

    // First visit / focus: try cache first
    const cached = await loadRidesFromCache();
    if (cached && cached.length > 0) {
      console.log(
        "⚡ [RideHistory] Displaying cached rides immediately (count:",
        cached.length,
        ")"
      );
      processRides(cached);
      setLoading(false); // stop shimmer right away
    } else {
      console.log(
        "⏳ [RideHistory] No usable cache — showing loading state until endpoint returns"
      );
      setLoading(true);
    }

    // Always go to the network afterwards (silent update)
    await fetchRidesFromEndpoint(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      console.log("👀 [RideHistory] Screen focused → loadRides()");
      loadRides(false);
    }, [loadRides])
  );

  const onRefresh = () => {
    console.log("🔄 [RideHistory] Pull-to-refresh triggered");
    loadRides(true);
  };

  const handleRebook = async (ride: any) => {
    try {
      const full = ride.fullRide;
      const multiPickup = full.deliveryMode === "multi_pickup" && Array.isArray(full.pickups) && full.pickups.length > 1;
      const distanceDetails = multiPickup
        ? {
            pickups: full.pickups.map((p: any) => ({ lat: p.pickupLatitude, lng: p.pickupLongitude })),
            deliveryPoints: (full.deliveryDropoff || []).slice(0, 1).map((d: any) => ({ lat: d.deliveryLatitude, lng: d.deliveryLongitude })),
          }
        : {
            pickupLat: full.pickup?.pickupLatitude,
            pickupLng: full.pickup?.pickupLongitude,
            deliveryPoints: full.deliveryDropoff || [],
          };

      // 1. Calculate price/distance
      const result = await dispatch(
        calculateTotalDistancePrice(distanceDetails)
      ).unwrap();

      // 2. Navigate with the correct schema expected by your choose_an_option screen
      router.push({
        pathname: "/(book)/choose_an_option",
        params: {
          pickupLocation: JSON.stringify(ride.fullRide.pickup),
          deliveryLocations: JSON.stringify(ride.fullRide.deliveryDropoff),
          choices: JSON.stringify(result.choices), // Using the choices from API result
          distance: result.totalDistanceInKm?.toString() || "",
          rideHistory: JSON.stringify(result.rideHistory || null),
          fromHistory: "true",
          isSurge: result?.isSurge === true ? "true" : "false",
          ...(multiPickup
            ? {
                deliveryMode: "multi_pickup",
                pickupLocations: JSON.stringify(
                  full.pickups.map((p: any) => ({
                    pickupLatitude: p.pickupLatitude,
                    pickupLongitude: p.pickupLongitude,
                    pickupAddress: p.pickupAddress,
                    senderName: p.senderName,
                    senderPhoneNumber: p.senderPhoneNumber,
                    notes: p.notes,
                    items: p.items,
                  })),
                ),
              }
            : {}),
        },
      });
    } catch (error) {
      console.error("Rebooking failed:", error);
      // Optional: addToast("Could not rebook. Please try again.", "error");
    }
  };

  // Gate the rebook action behind dispatcher availability, same as the
  // primary CTA on the home screen.
  const handleRebookPress = (ride: any) => {
    if (!isDispatcherActive) {
      showAlert("Notice", "Dispatch services are currently inactive.");
      return;
    }
    handleRebook(ride);
  };

  const filteredGroups = Array.from(ridesByMonth.entries())
    .map(([month, rides]) => ({
      month,
      rides: rides.filter((r) => filter === "all" || r.status === filter),
    }))
    .filter((group) => group.rides.length > 0);

  const renderRideItem = (item: any, isLast: boolean) => {
    const statusStyle = STATUS_STYLES[item.status] || STATUS_STYLES.arriving;

    return (
      <View key={item.id}>
        <Pressable
          style={styles.rideRow}
          onPress={() => {
            if (item?.fullRide) {
              router.push({
                pathname: "/finding_rider",
                params: { ride_id: item?.fullRide?._id },
              });
            }
          }}
        >
          <View style={styles.rideInfo}>
            <View style={styles.metaRow}>
              <AppText
                size={12.5}
                weight="regular"
                color={tc("#00000075")}
                style={styles.monoText}
              >
                {new Date(item.date).toLocaleDateString("en-NG", {
                  day: "2-digit",
                  month: "short",
                })}
              </AppText>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: tbg(statusStyle.bg) },
                ]}
              >
                <AppText
                  size={10.5}
                  weight="bold"
                  color={tc(statusStyle.fg)}
                  style={[styles.monoText, { letterSpacing: 0.5 }]}
                >
                  {item.label.toUpperCase()}
                </AppText>
              </View>
            </View>

            <AppText
              size={16}
              weight="bold"
              color={tc(theme.text)}
              numberOfLines={2}
              style={{ marginTop: 8, marginBottom: 4 }}
            >
              {item.address}
            </AppText>
            {!!item.stopsLabel && (
              <AppText size={12} weight="semibold" color={tc("#666")} style={{ marginBottom: 4 }}>
                {item.stopsLabel}
              </AppText>
            )}
            <AppText
              size={14}
              weight="regular"
              color={tc("#666")}
              style={styles.monoText}
            >
              {item.price > 0 ? `₦${item.price.toLocaleString()}` : "₦0"}
            </AppText>
            <TrackingCode ride={item.fullRide} variant="compact" style={{ marginTop: 8 }} />
          </View>

          <View style={styles.rightSection}>
            <TouchableOpacity
              style={[
                styles.rebookButton,
                !isDispatcherActive && styles.rebookButtonDisabled,
              ]}
              activeOpacity={isDispatcherActive ? 0.8 : 1}
              onPress={() => handleRebookPress(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons
                name={isDispatcherActive ? "repeat" : "ban-outline"}
                size={14}
                color={tc("#fff")}
              />
              <AppText
                size={13}
                weight="bold"
                color={tc("#fff")}
                style={{ marginLeft: 4 }}
              >
                {isDispatcherActive ? "Send Again" : "Unavailable"}
              </AppText>
            </TouchableOpacity>
          </View>
        </Pressable>
        {!isLast && <View style={styles.dotSeparator} />}
      </View>
    );
  };

  const emptyCopy = EMPTY_STATE_COPY[filter];

  return (
    <View
      style={[styles.container, { backgroundColor: theme.background, paddingTop: 10 }]}
    >
      {/* Header */}
      <View style={styles.header}>
        <GlassBackButton style={styles.backButton} />
        <View>
          <AppText
            size={10.5}
            weight="bold"
            color={tc(ACCENT)}
            style={[styles.monoText, { letterSpacing: 1.5, marginBottom: 2 }]}
          >
            PICKARS
          </AppText>
          <AppText size={17} weight="bold" color={tc(theme.text)}>
            Your Rides History
          </AppText>
        </View>
      </View>

      {/* Filter Toggles */}
      <View style={styles.filterWrapper}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTER_OPTIONS}
          keyExtractor={(item) => item}
          contentContainerStyle={styles.filterScroll}
          renderItem={({ item: option }) => {
            const isActive = filter === option;
            const label =
              option === "all"
                ? "All"
                : option.charAt(0).toUpperCase() + option.slice(1);
            return (
              <Pressable
                style={[
                  styles.filterTab,
                  isActive
                    ? { backgroundColor: tbg(INK), borderColor: tbd(INK) }
                    : {
                        backgroundColor: tbg("#fff"),
                        borderColor: tbd("rgba(23,20,15,0.14)"),
                      },
                ]}
                onPress={() => setFilter(option)}
              >
                {isActive && <View style={styles.filterActiveDot} />}
                <AppText
                  size={14}
                  weight={isActive ? "bold" : "medium"}
                  color={tc(isActive ? "#FFF" : theme.text)}
                  style={isActive ? styles.monoText : undefined}
                >
                  {label}
                </AppText>
              </Pressable>
            );
          }}
        />
      </View>

      {loading ? (
        <View style={[styles.listContent, { paddingHorizontal: 16 }]}>
          {[1, 2, 3].map((i) => (
            <View
              key={i}
              style={[styles.receiptCard, { marginBottom: 20, padding: 20 }]}
            >
              <Shimmer
                style={{
                  width: "40%",
                  height: 15,
                  borderRadius: 4,
                  marginBottom: 15,
                }}
              />
              <Shimmer
                style={{
                  width: "90%",
                  height: 20,
                  borderRadius: 4,
                  marginBottom: 10,
                }}
              />
              <Shimmer style={{ width: "60%", height: 15, borderRadius: 4 }} />
            </View>
          ))}
        </View>
      ) : filteredGroups.length === 0 ? (
        <View style={styles.center}>
          <View style={styles.emptyStampCircle}>
            <Ionicons name={emptyCopy.icon} size={34} color={tc(ACCENT)} />
          </View>
          <AppText
            size={15}
            weight="bold"
            color={tc(INK)}
            style={{ marginTop: 18 }}
          >
            {emptyCopy.label}
          </AppText>
          <AppText
            size={12.5}
            color={tc("#00000060")}
            style={[styles.monoText, { marginTop: 6, letterSpacing: 0.5 }]}
          >
            TRY A DIFFERENT FILTER
          </AppText>
        </View>
      ) : (
        <FlatList
          data={filteredGroups}
          keyExtractor={(item) => item.month}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={tc(ACCENT)}
            />
          }
          renderItem={({ item, index }) => {
            const totalAmount = item.rides.reduce((acc, r) => acc + r.price, 0);

            return (
              <FadeInUp index={index} style={styles.receiptWrapper}>
                <View style={styles.receiptCard}>
                  {/* Ticket Notches */}
                  <View style={styles.ticketNotchLeft} />
                  <View style={styles.ticketNotchRight} />

                  {/* Receipt Header */}
                  <View style={styles.receiptHeader}>
                    <View>
                      <AppText
                        size={13}
                        weight="bold"
                        color={tc("#00000075")}
                        style={[styles.monoText, { letterSpacing: 0.5 }]}
                      >
                        {item.month.toUpperCase()}
                      </AppText>
                    </View>
                    <Ionicons name="receipt-outline" size={22} color={tc(INK)} />
                  </View>

                  <View style={styles.dashedLine} />

                  {/* Receipt Body */}
                  <View style={styles.receiptBody}>
                    {item.rides.map((ride: any, index: number) =>
                      renderRideItem(ride, index === item.rides.length - 1)
                    )}
                  </View>

                  <View style={styles.dashedLine} />

                  {/* Receipt Footer Statement */}
                  <View style={styles.receiptFooter}>
                    <View style={styles.footerRow}>
                      <AppText
                        size={12.5}
                        weight="bold"
                        color={tc("#00000075")}
                        style={[styles.monoText, { letterSpacing: 0.5 }]}
                      >
                        TOTAL RIDES
                      </AppText>
                      <AppText
                        size={14}
                        weight="bold"
                        color={tc(theme.text)}
                        style={styles.monoText}
                      >
                        {item.rides.length}
                      </AppText>
                    </View>
                    <View style={[styles.footerRow, { marginTop: 10 }]}>
                      <AppText
                        size={12.5}
                        weight="bold"
                        color={tc("#00000075")}
                        style={[styles.monoText, { letterSpacing: 0.5 }]}
                      >
                        TOTAL AMOUNT
                      </AppText>
                      <AppText
                        size={20}
                        weight="bold"
                        color={tc(ACCENT)}
                        style={styles.monoText}
                      >
                        ₦{totalAmount.toLocaleString()}
                      </AppText>
                    </View>
                  </View>
                </View>
              </FadeInUp>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = themedSheet({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 64,
    paddingBottom: 24,
    gap: 12,
    paddingVertical: 24,
  },
  backButton: { padding: 4 },

  monoText: {
    fontFamily: MONO,
  },

  filterWrapper: { paddingBottom: 12 },
  filterScroll: { paddingHorizontal: 16 },
  filterTab: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 48,
    marginRight: 8,
    marginTop: 16,
  },
  filterActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FFF",
    marginRight: 7,
  },

  listContent: { paddingBottom: 60, paddingTop: 10 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
  },
  emptyStampCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFDF8",
    borderWidth: 2,
    borderColor: ACCENT,
    borderStyle: "dashed",
  },

  /* Receipt Styles */
  receiptWrapper: {
    marginBottom: 28,
    marginHorizontal: 16,
  },
  receiptCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    position: "relative",
    overflow: "hidden",
  },
  ticketNotchLeft: {
    position: "absolute",
    left: -10,
    top: 65,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PAGE_BG,
    zIndex: 10,
  },
  ticketNotchRight: {
    position: "absolute",
    right: -10,
    top: 65,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PAGE_BG,
    zIndex: 10,
  },
  receiptHeader: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dashedLine: {
    borderWidth: 1,
    borderColor: "#66666644",
    borderStyle: "dashed",
    marginHorizontal: -10,
    height: 0,
  },
  receiptBody: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  rideRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 16,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 48,
  },
  rideInfo: {
    flex: 1,
    paddingRight: 16,
  },
  rightSection: {
    alignItems: "flex-end",
    gap: 10,
  },
  rebookButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 48,
    backgroundColor: "#ff0000",
    borderWidth: 1.2,
    borderColor: ACCENT,
    borderStyle: "dashed",
  },
  rebookButtonDisabled: {
    backgroundColor: "#999999",
    borderColor: "#999999",
  },
  dotSeparator: {
    height: 1,
    backgroundColor: "#66666619",
  },
  receiptFooter: {
    backgroundColor: "#FF000007",
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});
