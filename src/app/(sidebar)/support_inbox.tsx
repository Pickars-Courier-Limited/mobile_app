/**
 * Support inbox — support admins only (server-enforced). Every ride report,
 * complaint and support message from customers and drivers lands here (and by
 * email + push). Open one to reply or call the person.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@/components/texts/AppText";
import { ScreenHeader, Segmented } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { useSocket } from "@/contexts/SocketContext";
import { CATEGORY_LABEL, StatusPill, when } from "@/components/support/SupportUI";
import { FadeInUp } from "@/theme/animations";
import { apiMessage, supportApi, type SupportTicket } from "@/services/api/support.api";

type Filter = "active" | "resolved" | "closed";

export default function SupportInboxScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const [filter, setFilter] = useState<Filter>("active");
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setTickets(await supportApi.admin.list(filter));
      setError(null);
    } catch (e: any) {
      setError(e?.response?.status === 403 ? "This account doesn't have support access." : apiMessage(e, "Couldn't load the inbox."));
      setTickets([]);
    } finally {
      setRefreshing(false);
    }
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  useEffect(() => {
    const on = () => load();
    socket.on("support:ticket", on);
    return () => {
      socket.off("support:ticket", on);
    };
  }, [socket, load]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Support inbox" />
      <View style={{ paddingHorizontal: 4 }}>
        <Segmented
          options={[
            { key: "active", label: "Active" },
            { key: "resolved", label: "Resolved" },
            { key: "closed", label: "Closed" },
          ]}
          value={filter}
          onChange={(v) => {
            setTickets(null);
            setFilter(v);
          }}
        />
      </View>
      {tickets === null ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(t) => t._id}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.primary} />}
          ListEmptyComponent={
            <View style={{ alignItems: "center", marginTop: 50 }}>
              <Ionicons name="checkmark-done-outline" size={42} color={theme.muted} />
              <AppText size={15} color={theme.muted} style={{ marginTop: 10, textAlign: "center" }}>
                {error || "Nothing here — all caught up."}
              </AppText>
            </View>
          }
          renderItem={({ item, index }) => (
            <FadeInUp index={index}>
              <Pressable
                onPress={() => router.push({ pathname: "/(sidebar)/support_ticket", params: { id: item._id, admin: "1" } })}
                style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, borderColor: item.unread ? theme.primary : theme.border, opacity: pressed ? 0.9 : 1 }]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <AppText size={15} weight="semibold" color={theme.text} numberOfLines={1} style={{ flex: 1 }}>
                    {item.requester?.name || "User"} · {item.requester?.role === "rider" ? "Driver" : "Customer"}
                  </AppText>
                  <AppText size={12} color={theme.muted}>
                    {when(item.lastMessageAt)}
                  </AppText>
                </View>
                <AppText size={12} color={theme.muted} style={{ marginTop: 2 }}>
                  {item.ticketCode} · {CATEGORY_LABEL[item.category]}
                  {item.reason ? ` · ${item.reason}` : ""}
                  {item.rideTrackingCode ? ` · ${item.rideTrackingCode}` : ""}
                </AppText>
                {!!item.preview && (
                  <AppText size={13} color={theme.text} numberOfLines={2} style={{ marginTop: 8 }}>
                    {item.preview}
                  </AppText>
                )}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
                  <StatusPill status={item.status} />
                  {item.unread > 0 && (
                    <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                      <AppText size={11} weight="bold" color={theme.onPrimary}>
                        {item.unread} new
                      </AppText>
                    </View>
                  )}
                </View>
              </Pressable>
            </FadeInUp>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 10 },
  badge: { borderRadius: 11, paddingHorizontal: 8, paddingVertical: 3 },
});
