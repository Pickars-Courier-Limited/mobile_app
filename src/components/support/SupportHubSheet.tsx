/**
 * Support dialog (home screen headset icon):
 *   - Message Support (new ticket)
 *   - your recent conversations with status; tap to open / reply
 *   - support admins: shortcut to the Support inbox (server-confirmed)
 *   - Mail us · WhatsApp us · socials
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { AppBottomModal } from "@/components/modals/AppBottomModal";
import { AppText } from "@/components/texts/AppText";
import { PillButton } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { SupportComposeSheet } from "@/components/support/SupportComposeSheet";
import { CATEGORY_LABEL, StatusPill, when } from "@/components/support/SupportUI";
import { supportApi, type SupportTicket } from "@/services/api/support.api";
import { useSupportContacts } from "@/services/support/supportContacts";
import { openExternal } from "@/services/security/safeParams";

const SOCIAL_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  instagram: "logo-instagram",
  x: "logo-x",
  facebook: "logo-facebook",
  linkedin: "logo-linkedin",
};

const THREAD_PATH = "/(sidebar)/support_ticket";
const LIST_PATH = "/(sidebar)/support";
const INBOX_PATH = "/(sidebar)/support_inbox";

export function SupportHubSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { theme } = useTheme();
  const router = useRouter();
  const contacts = useSupportContacts();
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [admin, setAdmin] = useState<{ open: number; unread: number } | null>(null);
  const [compose, setCompose] = useState(false);

  const load = useCallback(() => {
    supportApi
      .mine()
      .then(setTickets)
      .catch(() => setTickets([]));
    // Server decides who is a support admin (403 for everyone else).
    supportApi.admin
      .summary()
      .then(setAdmin)
      .catch(() => setAdmin(null));
  }, []);

  useEffect(() => {
    if (visible) load();
  }, [visible, load]);

  const go = (pathname: string, params?: Record<string, string>) => {
    onClose();
    setTimeout(() => router.push(params ? ({ pathname, params } as any) : (pathname as any)), 250);
  };

  const startNew = () => {
    onClose();
    setTimeout(() => setCompose(true), 350); // let the dialog close before the composer opens
  };

  const row = (icon: keyof typeof Ionicons.glyphMap, label: string, sub: string | null, onPress: () => void, tint?: string) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: theme.surfaceAlt, opacity: pressed ? 0.85 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.rowIcon, { backgroundColor: theme.surface }]}>
        <Ionicons name={icon} size={18} color={tint ?? theme.text} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText size={14} weight="semibold" color={theme.text}>
          {label}
        </AppText>
        {!!sub && (
          <AppText size={12} color={theme.muted} numberOfLines={1}>
            {sub}
          </AppText>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.muted} />
    </Pressable>
  );

  const recent = (tickets ?? []).slice(0, 4);

  return (
    <>
      <AppBottomModal visible={visible} onClose={onClose} scroll={false}>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={[styles.hero, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="headset" size={22} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText size={20} weight="bold" color={theme.text}>
                Support
              </AppText>
              <AppText size={13} color={theme.muted}>
                We're here to help — usually within a few hours.
              </AppText>
            </View>
          </View>

          <PillButton title="Message Support" onPress={startNew} style={{ marginTop: 16 }} icon={<Ionicons name="chatbubble-ellipses" size={18} color={theme.onPrimary} />} />

          {admin && (
            <View style={{ marginTop: 12 }}>
              {row("file-tray-full-outline", "Support inbox", `${admin.open} open · ${admin.unread} unread`, () => go(INBOX_PATH), theme.primary)}
            </View>
          )}

          <View style={styles.sectionHead}>
            <AppText size={12} weight="semibold" color={theme.muted}>
              YOUR CONVERSATIONS
            </AppText>
            {(tickets?.length ?? 0) > recent.length && (
              <Pressable onPress={() => go(LIST_PATH)} hitSlop={8}>
                <AppText size={12} weight="semibold" color={theme.primary}>
                  See all
                </AppText>
              </Pressable>
            )}
          </View>
          {tickets === null ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 14 }} />
          ) : recent.length === 0 ? (
            <AppText size={13} color={theme.muted} style={{ marginBottom: 6 }}>
              No conversations yet. Message us any time.
            </AppText>
          ) : (
            recent.map((t) => (
              <Pressable
                key={t._id}
                onPress={() => go(THREAD_PATH, { id: t._id })}
                style={({ pressed }) => [styles.ticket, { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.9 : 1 }]}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <AppText size={14} weight="semibold" color={theme.text} numberOfLines={1} style={{ flex: 1 }}>
                    {t.subject || CATEGORY_LABEL[t.category]}
                  </AppText>
                  <AppText size={11} color={theme.muted}>
                    {when(t.lastMessageAt)}
                  </AppText>
                </View>
                {!!t.preview && (
                  <AppText size={12} color={theme.muted} numberOfLines={1} style={{ marginTop: 2 }}>
                    {t.lastFrom === "admin" ? "Support: " : "You: "}
                    {t.preview}
                  </AppText>
                )}
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                  <StatusPill status={t.status} />
                  {t.unread > 0 && (
                    <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                      <AppText size={11} weight="bold" color={theme.onPrimary}>
                        {t.unread} new
                      </AppText>
                    </View>
                  )}
                </View>
              </Pressable>
            ))
          )}

          <View style={styles.sectionHead}>
            <AppText size={12} weight="semibold" color={theme.muted}>
              CONTACT US DIRECTLY
            </AppText>
          </View>
          <View style={{ gap: 8 }}>
            {row("mail-outline", `Mail us at ${contacts.email}`, null, () => void openExternal(contacts.mailto))}
            {contacts.whatsapp &&
              row("logo-whatsapp", `WhatsApp us at ${contacts.whatsapp.number}`, null, () => void openExternal(contacts.whatsapp!.url), "#25D366")}
          </View>

          <View style={styles.socials}>
            {contacts.socials.map((s) => (
              <Pressable
                key={s.key}
                onPress={() => void openExternal(s.url)}
                style={({ pressed }) => [styles.social, { backgroundColor: theme.surfaceAlt, opacity: pressed ? 0.8 : 1 }]}
                accessibilityRole="link"
                accessibilityLabel={`Pickars on ${s.label}`}
              >
                <Ionicons name={SOCIAL_ICON[s.key] ?? "link-outline"} size={20} color={theme.text} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </AppBottomModal>

      <SupportComposeSheet
        visible={compose}
        category="support"
        onClose={() => setCompose(false)}
        onCreated={(t) => router.push({ pathname: THREAD_PATH, params: { id: t._id } } as any)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  hero: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 20, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, padding: 12 },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  ticket: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 12, marginBottom: 8 },
  badge: { borderRadius: 11, paddingHorizontal: 8, paddingVertical: 3 },
  socials: { flexDirection: "row", gap: 10, marginTop: 14, marginBottom: 6, justifyContent: "center" },
  social: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
});
