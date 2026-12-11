/**
 * One support conversation.
 *   user mode   → your ticket: read replies, reply. No call button — only
 *                 Pickars Support can call you (the server refuses otherwise).
 *   admin mode  → (?admin=1, support admins only) full requester details,
 *                 reply, resolve/close, and Call the complainant in-app.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@/components/texts/AppText";
import { PillButton, ScreenHeader } from "@/components/ui/kit";
import { GlassIconButton } from "@/components/ui/GlassBackButton";
import { KeyboardSafe } from "@/components/layout/KeyboardSafe";
import { useTheme } from "@/contexts/ThemeContext";
import { useSocket } from "@/contexts/SocketContext";
import { useCall } from "@/contexts/CallContext";
import { showAlert } from "@/components/modals/AppAlert";
import { CATEGORY_LABEL, StatusPill, when } from "@/components/support/SupportUI";
import { safeId } from "@/services/security/safeParams";
import { apiMessage, supportApi, type SupportTicket } from "@/services/api/support.api";
import { ChatImage, ImageViewer } from "@/components/support/SupportImage";
import { pickImage } from "@/services/media/pickImage";

export default function SupportTicketScreen() {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; admin?: string }>();
  const id = safeId(params.id);
  const isAdminView = params.admin === "1" || params.admin === "true";
  const { socket } = useSocket();
  const { startCall, canStartCall } = useCall();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [photoProgress, setPhotoProgress] = useState<number | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const scroll = useRef<any>(null);

  const load = useCallback(async () => {
    if (!id) return setError("This conversation doesn't exist.");
    try {
      setTicket(isAdminView ? await supportApi.admin.get(id) : await supportApi.get(id));
      setError(null);
    } catch (e) {
      setError(apiMessage(e, "Couldn't load this conversation."));
    }
  }, [id, isAdminView]);

  useEffect(() => {
    load();
  }, [load]);

  // Live: replies (user) / new messages (admin) for THIS ticket.
  useEffect(() => {
    const ev = isAdminView ? "support:ticket" : "support:reply";
    const on = (p: { ticketId?: string }) => {
      if (p?.ticketId === id) load();
    };
    socket.on(ev, on);
    return () => {
      socket.off(ev, on);
    };
  }, [socket, id, isAdminView, load]);

  useEffect(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 120);
  }, [ticket?.messages?.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || !id || sending) return;
    setSending(true);
    try {
      setTicket(isAdminView ? await supportApi.admin.reply(id, body) : await supportApi.reply(id, body));
      setText("");
    } catch (e) {
      showAlert("Message not sent", apiMessage(e, "Please try again."));
    } finally {
      setSending(false);
    }
  };

  /** Camera or gallery → upload → photo message (the typed text goes along as its caption). */
  const sendPhoto = async () => {
    if (!id || sending || photoProgress !== null) return;
    const photo = await pickImage({ title: "Send a photo", message: "Take a photo or choose one from your gallery." });
    if (!photo) return;
    const caption = text.trim();
    setPhotoProgress(0);
    try {
      const next = isAdminView
        ? await supportApi.admin.sendPhoto(id, photo, caption, setPhotoProgress)
        : await supportApi.sendPhoto(id, photo, caption, setPhotoProgress);
      setTicket(next);
      if (caption) setText("");
    } catch (e) {
      showAlert("Photo not sent", apiMessage(e, (e as any)?.message || "Please try again."));
    } finally {
      setPhotoProgress(null);
    }
  };

  const setStatus = (status: "resolved" | "closed" | "open") =>
    id &&
    supportApi.admin
      .setStatus(id, status)
      .then(setTicket)
      .catch((e) => showAlert("Couldn't update", apiMessage(e, "Please try again.")));

  const manage = () =>
    showAlert("Conversation status", ticket ? `${ticket.ticketCode} is ${ticket.status}.` : "", [
      { text: "Cancel", style: "cancel" },
      { text: "Mark resolved", onPress: () => setStatus("resolved") },
      { text: "Close conversation", style: "destructive", onPress: () => setStatus("closed") },
      ...(ticket?.status === "closed" || ticket?.status === "resolved" ? [{ text: "Reopen", onPress: () => setStatus("open") }] : []),
    ]);

  // Support admins only (ticket.canCall comes from the admin endpoint; the
  // server also refuses call:start {ticketId} from anyone else).
  const callRequester = () => {
    if (!ticket?.requester || !canStartCall) return;
    startCall({
      ticketId: ticket._id,
      peerName: ticket.requester.name || "Customer",
      peerAvatar: ticket.requester.imageUrl || null,
      peerRole: ticket.requester.role,
      peerPhone: ticket.requester.phoneNumber ?? null,
    });
  };

  const closed = ticket?.status === "closed";

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScreenHeader
        title={ticket ? ticket.ticketCode : "Support"}
        right={
          isAdminView && ticket?.canCall ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <GlassIconButton icon="call" label={`Call ${ticket.requester?.name || "user"}`} color={theme.primary} size={40} onPress={callRequester} />
              <GlassIconButton icon="ellipsis-horizontal" label="Conversation status" color={theme.text} size={40} onPress={manage} />
            </View>
          ) : undefined
        }
      />
      <KeyboardSafe>
        {!ticket ? (
          error ? (
            <AppText size={14} color={theme.muted} style={{ textAlign: "center", marginTop: 40 }}>
              {error}
            </AppText>
          ) : (
            <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
          )
        ) : (
          <>
            <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
              <View style={[styles.head, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <AppText size={16} weight="semibold" color={theme.text}>
                  {ticket.subject || CATEGORY_LABEL[ticket.category]}
                </AppText>
                <AppText size={12} color={theme.muted} style={{ marginTop: 2, marginBottom: 8 }}>
                  {CATEGORY_LABEL[ticket.category]}
                  {ticket.rideTrackingCode ? ` · Order ${ticket.rideTrackingCode}` : ""}
                </AppText>
                {isAdminView && ticket.requester && (
                  <AppText size={13} color={theme.text} style={{ marginBottom: 8 }}>
                    {ticket.requester.name} · {ticket.requester.role === "rider" ? "Driver" : "Customer"}
                    {ticket.requester.phoneNumber ? ` · ${ticket.requester.phoneNumber}` : ""}
                  </AppText>
                )}
                <StatusPill status={ticket.status} />
                {isAdminView && (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                    {ticket.status === "closed" || ticket.status === "resolved" ? (
                      <PillButton title="Reopen" variant="inverse" onPress={() => setStatus("open")} style={{ flex: 1, minHeight: 40 }} />
                    ) : (
                      <PillButton title="Mark resolved" variant="inverse" onPress={() => setStatus("resolved")} style={{ flex: 1, minHeight: 40 }} />
                    )}
                    {ticket.status !== "closed" && (
                      <PillButton
                        title="Close"
                        variant="danger"
                        onPress={() =>
                          showAlert("Close this conversation?", "The user can't reply until you reopen it. They'll be told it was closed.", [
                            { text: "Cancel", style: "cancel" },
                            { text: "Close", style: "destructive", onPress: () => setStatus("closed") },
                          ])
                        }
                        style={{ flex: 1, minHeight: 40 }}
                      />
                    )}
                  </View>
                )}
                {!isAdminView && (
                  <AppText size={11} color={theme.muted} style={{ marginTop: 8 }}>
                    Pickars Support may call you about this. You'll see “Pickars Support” on the call screen.
                  </AppText>
                )}
              </View>

              {ticket.messages.map((m, i) => {
                const mine = isAdminView ? m.from === "admin" : m.from === "user";
                if (m.from === "system") {
                  return (
                    <AppText key={m._id ?? i} size={12} color={theme.muted} style={{ textAlign: "center", marginVertical: 8 }}>
                      {m.text}
                    </AppText>
                  );
                }
                return (
                  <View key={m._id ?? i} style={{ alignItems: mine ? "flex-end" : "flex-start", marginBottom: 10 }}>
                    <View
                      style={[
                        styles.bubble,
                        mine ? { backgroundColor: theme.primary, borderBottomRightRadius: 6 } : { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 6 },
                      ]}
                    >
                      {!mine && (
                        <AppText size={11} weight="semibold" color={theme.muted} style={{ marginBottom: 2 }}>
                          {m.from === "admin" ? "Pickars Support" : m.senderName || "User"}
                        </AppText>
                      )}
                      {!!m.imageUrl && (
                        <View style={{ marginTop: !mine ? 4 : 0, marginBottom: m.text ? 8 : 0 }}>
                          <ChatImage uri={m.imageUrl} mine={mine} onPress={() => setViewer(m.imageUrl!)} />
                        </View>
                      )}
                      {!!m.text && (
                        <AppText size={15} color={mine ? theme.onPrimary : theme.text}>
                          {m.text}
                        </AppText>
                      )}
                    </View>
                    <AppText size={10} color={theme.muted} style={{ marginTop: 3 }}>
                      {when(m.createdAt)}
                    </AppText>
                  </View>
                );
              })}
            </ScrollView>

            {closed ? (
              <View style={[styles.closed, { borderTopColor: theme.border, paddingBottom: insets.bottom + 12 }]}>
                <Ionicons name="lock-closed" size={14} color={theme.muted} />
                <AppText size={13} color={theme.muted} style={{ flex: 1 }}>
                  {isAdminView
                    ? "Closed. Reopen it to reply."
                    : "This conversation is closed. Start a new one from Support if you still need help."}
                </AppText>
                {isAdminView && (
                  <Pressable onPress={() => setStatus("open")} hitSlop={8}>
                    <AppText size={13} weight="semibold" color={theme.primary}>
                      Reopen
                    </AppText>
                  </Pressable>
                )}
              </View>
            ) : (
              <View style={[styles.inputBar, { borderTopColor: theme.border, backgroundColor: theme.background, paddingBottom: insets.bottom + 10 }]}>
                <Pressable
                  onPress={sendPhoto}
                  disabled={sending || photoProgress !== null}
                  style={[styles.attach, { backgroundColor: theme.surfaceAlt, opacity: sending ? 0.5 : 1 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Send a photo"
                  hitSlop={6}
                >
                  {photoProgress !== null ? (
                    photoProgress > 0 && photoProgress < 1 ? (
                      <AppText size={11} weight="semibold" color={theme.text}>
                        {Math.round(photoProgress * 100)}%
                      </AppText>
                    ) : (
                      <ActivityIndicator color={theme.text} />
                    )
                  ) : (
                    <Ionicons name="image-outline" size={21} color={theme.text} />
                  )}
                </Pressable>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder={isAdminView ? "Reply as Pickars Support…" : "Write a message…"}
                  placeholderTextColor={theme.inputPlaceholder}
                  keyboardAppearance={isDark ? "dark" : "light"}
                  multiline
                  maxLength={2000}
                  style={[styles.input, { borderWidth: 1, borderColor: theme.inputBorder, color: theme.text, backgroundColor: theme.surfaceAlt, fontFamily: "Lufga-Regular", letterSpacing: 0 }]}
                />
                <Pressable
                  onPress={send}
                  disabled={!text.trim() || sending}
                  style={[styles.send, { backgroundColor: theme.primary, opacity: !text.trim() || sending ? 0.5 : 1 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Send"
                >
                  {sending ? <ActivityIndicator color={theme.onPrimary} /> : <Ionicons name="arrow-up" size={20} color={theme.onPrimary} />}
                </Pressable>
              </View>
            )}
          </>
        )}
      </KeyboardSafe>
      <ImageViewer uri={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginBottom: 16 },
  bubble: { maxWidth: "82%", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 15 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  attach: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  closed: { flexDirection: "row", alignItems: "center", gap: 8, padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
