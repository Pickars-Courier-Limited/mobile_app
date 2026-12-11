/**
 * Calls: recent in-app calls, newest first, grouped by day. Each row shows the
 * other person, incoming / outgoing / missed, how long you talked and when.
 * "Call back" only while that ride is still on; ended or cancelled rides say so.
 * Same screen in Pickars and Pickars Driver (only PEER differs).
 */
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { useCall } from "@/contexts/CallContext";
import { callsApi, type CallLogEntry } from "@/services/api/calls.api";
import { PeerProfileSheet } from "@/components/profile/PeerProfileSheet";

/** Who the calls are with, in this app. */
const PEER = { role: "rider" as const, word: "your rider", fallback: "Your rider" };

const GREEN = "#16A34A";

const duration = (s: number) => {
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return m ? `${m}m ${r}s` : `${r}s`;
};

const dayLabel = (d: Date) => {
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};

const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

const initials = (name?: string) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

type Kind = "missed" | "incoming" | "outgoing" | "unanswered";
const kindOf = (c: CallLogEntry): Kind =>
  c.missed ? "missed" : !c.answered ? "unanswered" : c.direction === "outgoing" ? "outgoing" : "incoming";

const statusText = (c: CallLogEntry) => {
  switch (kindOf(c)) {
    case "missed":
      return "Missed call";
    case "unanswered":
      return c.direction === "outgoing" ? (c.reason === "rejected" ? "Declined" : "No answer") : "Declined";
    case "outgoing":
      return "Outgoing";
    default:
      return "Incoming";
  }
};

const STAGE: Record<string, [string, string]> = {
  finding_rider: ["Finding a rider", "#D97706"],
  picking_up: ["Rider on the way to pickup", "#2563EB"],
  in_transit: ["In transit", "#2563EB"],
  delivered: ["Ride ended · delivered", "#16A34A"],
  cancelled: ["Ride cancelled", "#DC2626"],
  deleted: ["Ride no longer available", "#71717A"],
};
const stageKey = (c: CallLogEntry) =>
  c.rideStage || (c.rideState === "ended" ? "delivered" : c.rideState === "cancelled" ? "cancelled" : c.rideState === "unknown" ? "deleted" : c.rideState === "active" ? "picking_up" : c.rideState === "pending" ? "finding_rider" : "");
const stageLabel = (c: CallLogEntry) => STAGE[stageKey(c)]?.[0] ?? null;
const stageColor = (c: CallLogEntry) => STAGE[stageKey(c)]?.[1] ?? "#71717A";

export default function CallsScreen({ inTab = false }: { inTab?: boolean }) {
  const { theme, isDark } = useTheme();
  const { startCall } = useCall();
  const [calls, setCalls] = useState<CallLogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "missed">("all");
  const [profileOf, setProfileOf] = useState<CallLogEntry | null>(null);

  const load = useCallback(async () => {
    try {
      setCalls(await callsApi.list());
      setError(null);
    } catch {
      setError("Couldn't load your calls. Pull down to try again.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const missedCount = calls?.filter((c) => c.missed).length ?? 0;
  const groups = useMemo(() => {
    const out: { day: string; items: CallLogEntry[] }[] = [];
    for (const c of (calls ?? []).filter((c) => filter === "all" || c.missed)) {
      const day = dayLabel(new Date(c.startedAt));
      const g = out[out.length - 1];
      if (g && g.day === day) g.items.push(c);
      else out.push({ day, items: [c] });
    }
    return out;
  }, [calls, filter]);

  const callBack = (c: CallLogEntry) =>
    c.rideId &&
    startCall({ rideId: c.rideId, peerName: c.peer?.name || PEER.fallback, peerAvatar: c.peer?.avatar ?? null, peerRole: PEER.role });

  const card = isDark ? theme.surface : "#FFFFFF";
  const chipBg = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)";
  const tone = (k: Kind) => (k === "missed" ? theme.danger : k === "unanswered" ? theme.muted : GREEN);

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={s.header}>
        {!inTab ? (
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Back" style={[s.back, { backgroundColor: chipBg }]}>
            <Ionicons name="chevron-back" size={20} color={theme.text} />
          </Pressable>
        ) : null}
        <Text style={[s.title, { color: theme.text }]}>Calls</Text>
      </View>

      {/* All / Missed */}
      <View style={[s.segment, { backgroundColor: chipBg }]}>
        {(["all", "missed"] as const).map((f) => {
          const on = filter === f;
          return (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[s.segBtn, on && { backgroundColor: card, ...SHADOW }]}
            >
              <Text style={[s.segText, { color: on ? theme.text : theme.textSecondary }]}>{f === "all" ? "All" : "Missed"}</Text>
              {f === "missed" && missedCount ? (
                <View style={[s.badge, { backgroundColor: theme.danger }]}>
                  <Text style={s.badgeText}>{missedCount > 99 ? "99+" : missedCount}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[s.body, inTab && { paddingBottom: 140 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        {error ? <Text style={[s.note, { color: theme.danger }]}>{error}</Text> : null}
        {calls === null && !error ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.textSecondary} /> : null}

        {calls && !groups.length && !error ? (
          <View style={s.empty}>
            <View style={[s.emptyIcon, { backgroundColor: chipBg }]}>
              <Ionicons name={filter === "missed" ? "checkmark-done" : "call-outline"} size={28} color={theme.textSecondary} />
            </View>
            <Text style={[s.emptyTitle, { color: theme.text }]}>{filter === "missed" ? "No missed calls" : "No calls yet"}</Text>
            <Text style={[s.note, { color: theme.textSecondary, textAlign: "center" }]}>
              {filter === "missed" ? "You're all caught up." : `Calls with ${PEER.word} show up here.`}
            </Text>
          </View>
        ) : null}

        {groups.map((g) => (
          <View key={g.day} style={{ marginBottom: 18 }}>
            <Text style={[s.day, { color: theme.textSecondary }]}>{g.day}</Text>
            <View style={[s.card, { backgroundColor: card }, !isDark && SHADOW]}>
              {g.items.map((c, i) => {
                const k = kindOf(c);
                const ended = c.rideState === "ended" || c.rideState === "cancelled";
                return (
                  <View key={c.id}>
                    {i ? <View style={[s.divider, { backgroundColor: theme.border }]} /> : null}
                    <View style={s.row}>
                      <Pressable
                        onPress={() => c.rideId && setProfileOf(c)}
                        disabled={!c.rideId}
                        accessibilityRole="button"
                        accessibilityLabel={`View ${c.peer?.name || "profile"}`}
                        hitSlop={4}
                      >
                        {c.peer?.avatar ? (
                          <Image source={{ uri: c.peer.avatar }} style={s.avatar} />
                        ) : (
                          <View style={[s.avatar, s.center, { backgroundColor: chipBg }]}>
                            <Text style={[s.initials, { color: theme.text }]}>{initials(c.peer?.name)}</Text>
                          </View>
                        )}
                        {/* ↗ outgoing · ↙ incoming / missed */}
                        <View style={[s.dir, s.center, { backgroundColor: tone(k), borderColor: card }]}>
                          <Ionicons
                            name={c.direction === "outgoing" ? "arrow-up" : "arrow-down"}
                            size={10}
                            color="#FFFFFF"
                            style={{ transform: [{ rotate: "45deg" }] }}
                          />
                        </View>
                      </Pressable>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={[s.name, { color: k === "missed" ? theme.danger : theme.text }]}>
                          {c.peer?.name || "Unknown"}
                        </Text>
                        <Text style={[s.meta, { color: theme.textSecondary }]} numberOfLines={1}>
                          <Text style={{ color: tone(k) }}>{statusText(c)}</Text>
                          {c.answered ? ` · ${duration(c.duration)}` : ""}
                        </Text>
                        {stageLabel(c) ? (
                          <View style={[s.pill, { backgroundColor: stageColor(c) + "22" }]}>
                            <Text style={[s.pillText, { color: stageColor(c) }]}>{stageLabel(c)}</Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={s.right}>
                        <Text style={[s.time, { color: theme.textSecondary }]}>{time(new Date(c.startedAt))}</Text>
                        {c.canCallBack ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Call ${c.peer?.name || "back"}`}
                            onPress={() => callBack(c)}
                            hitSlop={8}
                            style={({ pressed }) => [s.callBtn, s.center, { backgroundColor: GREEN, opacity: pressed ? 0.8 : 1 }]}
                          >
                            <Ionicons name="call" size={15} color="#FFFFFF" />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      <PeerProfileSheet
        visible={!!profileOf}
        rideId={profileOf?.rideId ?? null}
        peerId={profileOf?.peer?.id ?? null}
        fallbackName={profileOf?.peer?.name}
        fallbackAvatar={profileOf?.peer?.avatar}
        onClose={() => setProfileOf(null)}
      />
    </SafeAreaView>
  );
}

const SHADOW = {
};

const s = StyleSheet.create({
  screen: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 32, fontFamily: "Lufga-SemiBold", letterSpacing: -0.5 },
  segment: { flexDirection: "row", marginHorizontal: 20, marginBottom: 16, borderRadius: 14, padding: 4 },
  segBtn: { flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", paddingVertical: 9, borderRadius: 11 },
  segText: { fontSize: 14, fontFamily: "Lufga-Medium" },
  badge: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#FFFFFF", fontSize: 11, fontFamily: "Lufga-SemiBold" },
  body: { paddingHorizontal: 20, paddingBottom: 48 },
  day: { fontSize: 13, fontFamily: "Lufga-Medium", marginBottom: 8, marginLeft: 4 },
  card: { borderRadius: 22, paddingVertical: 4 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 78 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, paddingVertical: 12 },
  avatar: { width: 50, height: 50, borderRadius: 25 },
  initials: { fontSize: 16, fontFamily: "Lufga-SemiBold" },
  dir: { position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, borderWidth: 2 },
  name: { fontSize: 16, fontFamily: "Lufga-Medium" },
  meta: { fontSize: 13, fontFamily: "Lufga-Regular", marginTop: 3 },
  pill: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6 },
  pillText: { fontSize: 11, fontFamily: "Lufga-Medium" },
  right: { alignItems: "flex-end", gap: 8 },
  time: { fontSize: 12, fontFamily: "Lufga-Regular" },
  callBtn: { width: 34, height: 34, borderRadius: 17 },
  note: { fontSize: 13, lineHeight: 19, marginBottom: 14, marginHorizontal: 4, fontFamily: "Lufga-Regular" },
  empty: { alignItems: "center", marginTop: 60, gap: 8 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  emptyTitle: { fontSize: 17, fontFamily: "Lufga-SemiBold" },
});
