/**
 * Support — your conversations with Pickars Support, and a button to start a
 * new one. Replies arrive here (and as a push notification).
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@/components/texts/AppText";
import { PillButton, ScreenHeader } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { useSocket } from "@/contexts/SocketContext";
import { SupportComposeSheet } from "@/components/support/SupportComposeSheet";
import { CATEGORY_LABEL, StatusPill, when } from "@/components/support/SupportUI";
import { FadeInUp } from "@/theme/animations";
import { supportApi, type SupportTicket } from "@/services/api/support.api";

export default function SupportScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [compose, setCompose] = useState(false);

  const load = useCallback(async () => {
    try {
      setTickets(await supportApi.mine());
    } catch {
      setTickets((t) => t ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    const onReply = () => load();
    socket.on("support:reply", onReply);
    return () => {
      socket.off("support:reply", onReply);
    };
  }, [socket, load]);

  const open = (t: SupportTicket) => router.push({ pathname: "/(sidebar)/support_ticket", params: { id: t._id } });

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Support" />
      {tickets === null ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(t) => t._id}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.primary} />}
          ListHeaderComponent={
            <AppText size={13} color={theme.muted} style={{ marginBottom: 14 }}>
              Questions, payment issues or a problem with a ride — message us and our team will reply here.
            </AppText>
          }
          ListEmptyComponent={
            <View style={{ alignItems: "center", marginTop: 50 }}>
              <Ionicons name="chatbubbles-outline" size={42} color={theme.muted} />
              <AppText size={15} color={theme.muted} style={{ marginTop: 10 }}>
                No conversations yet
              </AppText>
            </View>
          }
          renderItem={({ item, index }) => (
            <FadeInUp index={index}>
              <Pressable
                onPress={() => open(item)}
                style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.9 : 1 }]}
                accessibilityRole="button"
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <AppText size={15} weight="semibold" color={theme.text} numberOfLines={1} style={{ flex: 1 }}>
                    {item.subject || CATEGORY_LABEL[item.category]}
                  </AppText>
                  <AppText size={12} color={theme.muted}>
                    {when(item.lastMessageAt)}
                  </AppText>
                </View>
                <AppText size={12} color={theme.muted} style={{ marginTop: 2 }}>
                  {item.ticketCode}
                  {item.rideTrackingCode ? ` · Order ${item.rideTrackingCode}` : ""}
                </AppText>
                {!!item.preview && (
                  <AppText size={13} color={theme.text} numberOfLines={2} style={{ marginTop: 8 }}>
                    {item.lastFrom === "admin" ? "Support: " : "You: "}
                    {item.preview}
                  </AppText>
                )}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
                  <StatusPill status={item.status} />
                  {item.unread > 0 && (
                    <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                      <AppText size={11} weight="bold" color={theme.onPrimary}>
                        {item.unread}
                      </AppText>
                    </View>
                  )}
                </View>
              </Pressable>
            </FadeInUp>
          )}
        />
      )}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: theme.background }]}>
        <PillButton title="Message Support" onPress={() => setCompose(true)} />
      </View>
      <SupportComposeSheet visible={compose} category="support" onClose={() => setCompose(false)} onCreated={(t) => open(t)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 10 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10 },
});
