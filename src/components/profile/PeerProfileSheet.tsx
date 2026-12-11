/**
 * Bottom sheet with the other person's brief profile on a ride: photo, name,
 * rating, deliveries, member since, and (for riders) the bike and plate.
 * Same component in Pickars and Pickars Driver.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/contexts/ThemeContext";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { peerProfileApi, type PeerProfile } from "@/services/api/peerProfile.api";

const initials = (name?: string) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

const since = (iso: string | null) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", year: "numeric" });
};

const cap = (s?: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

export function PeerProfileSheet({
  rideId,
  peerId,
  visible,
  onClose,
  fallbackName,
  fallbackAvatar,
}: {
  rideId: string | null;
  /** Load by person instead (works after the ride is deleted). */
  peerId?: string | null;
  visible: boolean;
  onClose: () => void;
  /** Shown while loading. */
  fallbackName?: string;
  fallbackAvatar?: string | null;
}) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [p, setP] = useState<PeerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || (!rideId && !peerId)) return;
    let live = true;
    setP(null);
    setError(null);
    (rideId
      ? peerProfileApi.forRide(rideId).catch((e) => (peerId ? peerProfileApi.forPerson(peerId) : Promise.reject(e)))
      : peerProfileApi.forPerson(peerId as string))
      .then((x) => live && setP(x))
      .catch(() => live && setError("Couldn't load this profile."));
    return () => {
      live = false;
    };
  }, [visible, rideId, peerId]);

  const sheet = isDark ? theme.surface : "#FFFFFF";
  const tile = isDark ? "rgba(255,255,255,0.06)" : "#F4F4F5";
  const name = p?.name || fallbackName || "";
  const avatar = p?.avatar ?? fallbackAvatar ?? null;
  const vehicle = p?.vehicle;
  const vehicleLine = vehicle ? [cap(vehicle.color), vehicle.name || cap(vehicle.type)].filter(Boolean).join(" ") : "";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.wrap}>
      <BlurBackdrop onPress={onClose} />
      <View style={[s.sheet, { backgroundColor: sheet, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={[s.grab, { backgroundColor: theme.border }]} />

        <View style={s.head}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={s.avatar} />
          ) : (
            <View style={[s.avatar, s.center, { backgroundColor: tile }]}>
              <Text style={[s.initials, { color: theme.text }]}>{initials(name)}</Text>
            </View>
          )}
          <View style={s.nameRow}>
            <Text style={[s.name, { color: theme.text }]} numberOfLines={1}>
              {name}
            </Text>
            {p?.verified ? <Ionicons name="checkmark-circle" size={18} color="#16A34A" /> : null}
          </View>
          <Text style={[s.role, { color: theme.textSecondary }]}>{p?.role === "rider" ? "Pickars rider" : p ? "Pickars customer" : " "}</Text>
        </View>

        {!p && !error ? <ActivityIndicator style={{ marginVertical: 28 }} color={theme.textSecondary} /> : null}
        {error ? <Text style={[s.error, { color: theme.danger }]}>{error}</Text> : null}

        {p ? (
          <>
            <View style={s.stats}>
              {p.rating ? (
              <View style={[s.stat, { backgroundColor: tile }]}>
                <View style={s.statTop}>
                  <Ionicons name="star" size={15} color="#F5A623" />
                  <Text style={[s.statValue, { color: theme.text }]}>{p.rating.count ? p.rating.average.toFixed(1) : "New"}</Text>
                </View>
                <Text style={[s.statLabel, { color: theme.textSecondary }]}>
                  {p.rating.count ? `${p.rating.count} rating${p.rating.count === 1 ? "" : "s"}` : "No ratings yet"}
                </Text>
              </View>
              ) : null}
              <View style={[s.stat, { backgroundColor: tile }]}>
                <Text style={[s.statValue, { color: theme.text }]}>{p.deliveries.toLocaleString()}</Text>
                <Text style={[s.statLabel, { color: theme.textSecondary }]}>{p.deliveries === 1 ? "Delivery" : "Deliveries"}</Text>
              </View>
              <View style={[s.stat, { backgroundColor: tile }]}>
                <Text style={[s.statValue, { color: theme.text }]}>{since(p.memberSince)}</Text>
                <Text style={[s.statLabel, { color: theme.textSecondary }]}>Member since</Text>
              </View>
            </View>

            {vehicle && (vehicleLine || vehicle.plate) ? (
              <View style={[s.vehicle, { backgroundColor: tile }]}>
                <View style={[s.vIcon, s.center, { backgroundColor: sheet }]}>
                  <Ionicons name="bicycle" size={20} color={theme.text} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.vTitle, { color: theme.text }]}>{vehicleLine || "Vehicle"}</Text>
                  <Text style={[s.vSub, { color: theme.textSecondary }]}>Check the plate before you hand over</Text>
                </View>
                {vehicle.plate ? (
                  <View style={[s.plate, { borderColor: theme.text }]}>
                    <Text style={[s.plateText, { color: theme.text }]}>{vehicle.plate.toUpperCase()}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={({ pressed }) => [s.done, { backgroundColor: tile, opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={[s.doneText, { color: theme.text }]}>Done</Text>
        </Pressable>
      </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 18 },
  center: { alignItems: "center", justifyContent: "center" },
  head: { alignItems: "center", marginBottom: 18 },
  avatar: { width: 84, height: 84, borderRadius: 42, marginBottom: 12 },
  initials: { fontSize: 28, fontFamily: "Lufga-SemiBold" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "90%" },
  name: { fontSize: 22, fontFamily: "Lufga-SemiBold" },
  role: { fontSize: 13, fontFamily: "Lufga-Regular", marginTop: 3 },
  error: { textAlign: "center", fontSize: 13, fontFamily: "Lufga-Regular", marginVertical: 20 },
  stats: { flexDirection: "row", gap: 10, marginBottom: 12 },
  stat: { flex: 1, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 8, alignItems: "center" },
  statTop: { flexDirection: "row", alignItems: "center", gap: 4 },
  statValue: { fontSize: 17, fontFamily: "Lufga-SemiBold" },
  statLabel: { fontSize: 12, fontFamily: "Lufga-Regular", marginTop: 3, textAlign: "center" },
  vehicle: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 14, marginBottom: 12 },
  vIcon: { width: 40, height: 40, borderRadius: 20 },
  vTitle: { fontSize: 15, fontFamily: "Lufga-Medium", textAlign: "left" },
  vSub: { fontSize: 12, fontFamily: "Lufga-Regular", marginTop: 3, textAlign: "left" },
  plate: { borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  plateText: { fontSize: 13, fontFamily: "Lufga-SemiBold", letterSpacing: 1 },
  done: { borderRadius: 999, paddingVertical: 15, alignItems: "center", marginTop: 6 },
  doneText: { fontSize: 15, fontFamily: "Lufga-Medium" },
});
