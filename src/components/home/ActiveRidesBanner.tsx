import { FadeInUp } from "@/theme/animations";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { openExternal } from "@/services/security/safeParams";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@/components/texts/AppText";
import { TrackingCode } from "@/components/ui/TrackingCode";
import { useAppDispatch } from "@/store/hooks";
import { getRidesOngoingForCustomer } from "@/store/slices/rides/rides.thunks";
import type { Ride } from "@/store/slices/rides/rides.types";
import { useSocket } from "@/contexts/SocketContext";
import { useCall } from "@/contexts/CallContext";
import { useInAppCallsEnabled } from "@/services/calls/inAppCallSettings";
import { PeerProfileSheet } from "@/components/profile/PeerProfileSheet";

const RIDE_HISTORY_ROUTE = "/(sidebar)/ride_history";

const WHITE = "#FFFFFF";
const SURFACE = "#000000";
const PILL = "#262626";
const BORDER = "rgba(255, 255, 255, 0.14)";
const MUTED = "rgba(255, 255, 255, 0.68)";
const AVATAR = 38;

type Colors = {
  surface: string;
  border: string;
  textPrimary: string;
  textMuted: string;
};

const titleCase = (s?: string) =>
  String(s || "")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

const statusOf = (ride: Ride) => {
  const r = ride as any;
  if (r.startRide?.isStarted) {
    return { label: "On the way to drop-off", started: true };
  }
  return { label: "Rider coming to pickup", started: false };
};

const riderPhoto = (rider: any): string | null =>
  rider?.imageUrl ||
  rider?.userId?.imageUrl ||
  rider?.avatar ||
  rider?.profileImage ||
  rider?.profilePicture ||
  rider?.photo ||
  null;

function RideCard({
  ride,
  moreCount,
  onPress,
  onCall,
  onMessage,
  onSeeAll,
}: {
  ride: Ride;
  moreCount: number;
  onPress: () => void;
  onCall: () => void;
  onMessage: () => void;
  onSeeAll: () => void;
}) {
  const st = statusOf(ride);
  const [showProfile, setShowProfile] = useState(false);
  const rider = ride.rider as any;
  const riderName =
    titleCase(`${rider?.firstName || ""} ${rider?.lastName || ""}`) ||
    "Your rider";
  const plate = rider?.plateNumber
    ? String(rider.plateNumber).toUpperCase()
    : null;
  const stops = (ride.deliveryDropoff || []).length;
  const photo = riderPhoto(rider);

  const metaParts = [
    st.label,
    plate,
    stops > 1 ? `${stops} stops` : null,
  ].filter(Boolean);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}
      accessibilityRole="button"
      accessibilityLabel={`${st.label}. ${riderName}. Open ride`}
    >
      <View style={styles.row}>
        <Pressable
          onPress={() => setShowProfile(true)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`View ${riderName}'s profile`}
        >
          {photo ? (
            <Image source={{ uri: photo }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <AppText size={14} weight="bold" color={WHITE}>
                {riderName.charAt(0).toUpperCase()}
              </AppText>
            </View>
          )}
        </Pressable>
        <PeerProfileSheet
          visible={showProfile}
          rideId={String(ride._id)}
          fallbackName={riderName}
          fallbackAvatar={photo || null}
          onClose={() => setShowProfile(false)}
        />

        <View style={styles.info}>
          <View style={styles.topLine}>
            <AppText
              size={15}
              weight="semibold"
              color={WHITE}
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {riderName}
            </AppText>
            <TrackingCode ride={ride} variant="compact" onDark label={null} />
          </View>

          <AppText size={12} color={MUTED} numberOfLines={1}>
            {metaParts.join(" · ")}
          </AppText>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={onCall}
            hitSlop={6}
            style={({ pressed }) => [
              styles.iconBtn,
              pressed && { opacity: 0.7 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Call ${riderName}`}
          >
            <Ionicons name="call" size={16} color={WHITE} />
          </Pressable>

          <Pressable
            onPress={onMessage}
            hitSlop={6}
            style={({ pressed }) => [
              styles.iconBtn,
              pressed && { opacity: 0.7 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Message ${riderName}`}
          >
            <Ionicons name="chatbubble" size={16} color={WHITE} />
          </Pressable>
        </View>
      </View>

      {moreCount > 0 && (
        <Pressable
          onPress={onSeeAll}
          hitSlop={8}
          style={({ pressed }) => [
            styles.moreRow,
            pressed && { opacity: 0.75 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`${moreCount} more active ${moreCount === 1 ? "ride" : "rides"}. See all in ride history`}
        >
          <AppText size={11} weight="semibold" color={WHITE}>
            +{moreCount} more {moreCount === 1 ? "ride" : "rides"} · See all
          </AppText>
          <Ionicons name="chevron-forward" size={12} color={MUTED} />
        </Pressable>
      )}
    </Pressable>
  );
}

export function ActiveRidesBanner({
  style,
  historyRoute = RIDE_HISTORY_ROUTE,
  onCallRider,
  onMessageRider,
}: {
  colors?: Colors;
  style?: any;
  historyRoute?: string;
  onCallRider?: (ride: Ride) => void;
  onMessageRider?: (ride: Ride) => void;
}) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { socket } = useSocket();
  const { startCall, canStartCall } = useCall();
  const inAppCallsEnabled = useInAppCallsEnabled();
  const [rides, setRides] = useState<Ride[]>([]);
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const res = await dispatch(getRidesOngoingForCustomer()).unwrap();
      setRides(Array.isArray(res?.rides) ? res.rides : []);
    } catch {
      /* keep what we have; offline or not signed in */
    } finally {
      loading.current = false;
    }
  }, [dispatch]);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 30000);
      return () => clearInterval(t);
    }, [load]),
  );

  useEffect(() => {
    if (!socket) return;
    const refresh = () => load();
    socket.on("rideBooked", refresh);
    return () => {
      socket.off("rideBooked", refresh);
    };
  }, [socket, load]);

  if (!rides.length) return null;

  const open = (ride: Ride) =>
    router.push({
      pathname: "/(book)/finding_rider",
      params: { ride_id: ride._id },
    });

  const riderOf = (ride: Ride) => {
    const r = (ride.rider || {}) as any;
    const name =
      titleCase(`${r.firstName || ""} ${r.lastName || ""}`) || "Your rider";
    const id = typeof r.userId === "object" ? r.userId?._id : r.userId;
    return { r, name, id: id ? String(id) : "", photo: riderPhoto(r) };
  };

  const messageRider = (ride: Ride) => {
    const { r, name, id } = riderOf(ride);
    router.push({
      pathname: "/(book)/messages",
      params: {
        rideId: ride._id,
        riderId: id,
        plateNumber: r.plateNumber ?? "",
        driverName: name,
        imageUrl: riderPhoto(r) ?? "",
        phoneNumber: r.phoneNumber ?? "",
      },
    });
  };

  const callRider = (ride: Ride) => {
    const { r, name, photo } = riderOf(ride);
    if (inAppCallsEnabled && canStartCall) {
      // Waits for the call service; if unreachable shows "In-app calling
      // unavailable" with Call phone number / Message. Offline riders get
      // "Your rider is offline at the moment".
      startCall({
        rideId: ride._id,
        peerName: name,
        peerAvatar: photo,
        peerPhone: r.phoneNumber ?? null,
        onMessage: () => messageRider(ride),
      });
      return;
    }
    if (r.phoneNumber) {
      openExternal(`tel:${r.phoneNumber}`).then((ok) => { if (!ok) open(ride); });
      return;
    }
    open(ride);
  };

  const first = rides[0];
  const more = rides.length - 1;

  return (
    <FadeInUp style={style} pointerEvents="box-none">
      <RideCard
        key={first._id}
        ride={first}
        moreCount={more}
        onPress={() => open(first)}
        onCall={() => (onCallRider ? onCallRider(first) : callRider(first))}
        onMessage={() =>
          onMessageRider ? onMessageRider(first) : messageRider(first)
        }
        onSeeAll={() => router.push(historyRoute as any)}
      />
    </FadeInUp>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: SURFACE,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
  },
  avatarFallback: {
    backgroundColor: PILL,
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    gap: 2,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PILL,
    alignItems: "center",
    justifyContent: "center",
  },
  moreRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER,
  },
});
