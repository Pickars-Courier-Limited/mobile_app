// app/ride-history.tsx
import { useState, useEffect, useRef, useCallback } from "react";
import {
  StyleSheet,
  View,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Animated,
  Platform,
} from "react-native";
import { useDispatch } from "react-redux";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { AppDispatch } from "@/api/store";
import {
  getRidesForCustomer,
  calculateTotalDistancePrice,
} from "@/api/Rides/Rides";

/**
 * Same WAYBILL identity as choose_an_option: ink + one beacon-orange
 * accent, monospace for anything ticket-like (dates, amounts, totals,
 * status), everything else quiet. This screen was already reaching for a
 * receipt metaphor (notches, dashed rules) — this pass corrects the accent
 * to match the rest of the app and finishes the paper motif properly.
 */
const INK = "#17140F";
const ACCENT = "#FF0000"; // beacon-orange, matched to the rest of the app
const ACCENT_DIM = "#FF000008";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const PAGE_BG = "#F4F4F4"; // warm kraft tone instead of flat grey

const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  ongoing: { bg: ACCENT, fg: "#FFFFFF" }, // happening right now — the one solid fill
  arriving: { bg: ACCENT_DIM, fg: ACCENT },
  finished: { bg: "rgba(23,20,15,0.07)", fg: INK },
  cancelled: { bg: "rgba(179,38,30,0.1)", fg: "#B3261E" },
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
  const dispatch = useDispatch<AppDispatch>();

  const [ridesByMonth, setRidesByMonth] = useState<Map<string, any[]>>(
    new Map()
  );
  const [filter, setFilter] = useState<FilterType>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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
      <Animated.View style={[style, { opacity, backgroundColor: "#E0E0E0" }]} />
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

      const processedRide = {
        id: ride._id,
        trackingId: ride.trackingId,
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

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  };

  const fetchRides = async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true);
      const response = await dispatch(getRidesForCustomer()).unwrap();
      const ridesData = response?.rides || response || [];

      const sortedRides = [...ridesData].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      processRides(sortedRides);
    } catch (error) {
      console.error("Failed to fetch rides:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchRides();
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchRides(true);
  };

  const handleRebook = async (ride: any) => {
    try {
      const distanceDetails = {
        pickupLat: ride.fullRide.pickup?.pickupLatitude,
        pickupLng: ride.fullRide.pickup?.pickupLongitude,
        deliveryPoints: ride.fullRide.deliveryDropoff || [],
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
        },
      });
    } catch (error) {
      console.error("Rebooking failed:", error);
      // Optional: addToast("Could not rebook. Please try again.", "error");
    }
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
        <TouchableOpacity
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
                color="#00000075"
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
                  { backgroundColor: statusStyle.bg },
                ]}
              >
                <AppText
                  size={10.5}
                  weight="bold"
                  color={statusStyle.fg}
                  style={[styles.monoText, { letterSpacing: 0.5 }]}
                >
                  {item.label.toUpperCase()}
                </AppText>
              </View>
            </View>

            <AppText
              size={16}
              weight="bold"
              color={theme.text}
              numberOfLines={2}
              style={{ marginTop: 8, marginBottom: 4 }}
            >
              {item.address}
            </AppText>
            <AppText
              size={14}
              weight="regular"
              color={"#666"}
              style={styles.monoText}
            >
              {item.price > 0 ? `₦${item.price.toLocaleString()}` : "₦0"}
            </AppText>
          </View>

          <View style={styles.rightSection}>
            <TouchableOpacity
              style={styles.rebookButton}
              onPress={() => handleRebook(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="repeat" size={14} color={ACCENT} />
              <AppText
                size={13}
                weight="bold"
                color={ACCENT}
                style={{ marginLeft: 4 }}
              >
                Send Again
              </AppText>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
        {!isLast && <View style={styles.dotSeparator} />}
      </View>
    );
  };

  const emptyCopy = EMPTY_STATE_COPY[filter];

  return (
    <View
      style={[styles.container, { backgroundColor: PAGE_BG, paddingTop: 10 }]}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <View>
          <AppText
            size={10.5}
            weight="bold"
            color={ACCENT}
            style={[styles.monoText, { letterSpacing: 1.5, marginBottom: 2 }]}
          >
            PICKARS
          </AppText>
          <AppText size={17} weight="bold" color={theme.text}>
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
              <TouchableOpacity
                style={[
                  styles.filterTab,
                  isActive
                    ? { backgroundColor: INK, borderColor: INK }
                    : {
                        backgroundColor: "#fff",
                        borderColor: "rgba(23,20,15,0.14)",
                      },
                ]}
                onPress={() => setFilter(option)}
              >
                {isActive && <View style={styles.filterActiveDot} />}
                <AppText
                  size={14}
                  weight={isActive ? "bold" : "medium"}
                  color={isActive ? "#FFF" : theme.text}
                  style={isActive ? styles.monoText : undefined}
                >
                  {label}
                </AppText>
              </TouchableOpacity>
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
            <Ionicons name={emptyCopy.icon} size={34} color={ACCENT} />
          </View>
          <AppText
            size={15}
            weight="bold"
            color={INK}
            style={{ marginTop: 18 }}
          >
            {emptyCopy.label}
          </AppText>
          <AppText
            size={12.5}
            color="#00000060"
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
              tintColor={ACCENT}
            />
          }
          renderItem={({ item }) => {
            const totalAmount = item.rides.reduce((acc, r) => acc + r.price, 0);

            return (
              <Animated.View
                style={[styles.receiptWrapper, { opacity: fadeAnim }]}
              >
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
                        color="#00000075"
                        style={[styles.monoText, { letterSpacing: 0.5 }]}
                      >
                        {item.month.toUpperCase()}
                      </AppText>
                    </View>
                    <Ionicons name="receipt-outline" size={22} color={INK} />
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
                        color="#00000075"
                        style={[styles.monoText, { letterSpacing: 0.5 }]}
                      >
                        TOTAL RIDES
                      </AppText>
                      <AppText
                        size={14}
                        weight="bold"
                        color={theme.text}
                        style={styles.monoText}
                      >
                        {item.rides.length}
                      </AppText>
                    </View>
                    <View style={[styles.footerRow, { marginTop: 10 }]}>
                      <AppText
                        size={12.5}
                        weight="bold"
                        color="#00000075"
                        style={[styles.monoText, { letterSpacing: 0.5 }]}
                      >
                        TOTAL AMOUNT
                      </AppText>
                      <AppText
                        size={20}
                        weight="bold"
                        color={ACCENT}
                        style={styles.monoText}
                      >
                        ₦{totalAmount.toLocaleString()}
                      </AppText>
                    </View>
                  </View>
                </View>
              </Animated.View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: ACCENT_DIM,
    borderWidth: 1.2,
    borderColor: ACCENT,
    borderStyle: "dashed",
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
