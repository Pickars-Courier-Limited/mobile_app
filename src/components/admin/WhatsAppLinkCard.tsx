/**
 * Admin → Push & settings: is the server's WhatsApp (OTP + bot) linked?
 * When it isn't, shows the QR to scan from the Pickars WhatsApp phone
 * (WhatsApp → Linked devices → Link a device). "Link again" unlinks the
 * server and shows a fresh QR. Once linked, the server keeps the login in
 * the database, so deploys don't log it out.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/contexts/ThemeContext";
import httpClient from "@/services/api/httpClient";

type Link = { status: string; connected: boolean; lastError: string | null; qr: { image: string; at: number } | null };

const LABEL: Record<string, string> = {
  open: "Linked",
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  conflict: "In use elsewhere",
  logged_out: "Not linked",
  stopped: "Stopped",
  disabled: "Turned off",
  idle: "Starting…",
};

export function WhatsAppLinkCard() {
  const { theme, isDark } = useTheme();
  const [link, setLink] = useState<Link | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await httpClient.get<Link>("/api/v1/whatsapp-link");
      setLink(r.data);
      setError(null);
    } catch (e: any) {
      setError(e?.response?.status === 404 ? "The server doesn't support this yet (deploy pending)." : "Couldn't reach the server.");
    }
  }, []);

  // Poll quickly while waiting for a scan, slowly once linked.
  useEffect(() => {
    load();
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(load, link?.connected ? 30000 : 4000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load, link?.connected]);

  const relink = () =>
    Alert.alert(
      "Link WhatsApp again?",
      "This unlinks the server from WhatsApp. Sign-in codes won't go out on WhatsApp until you scan the new QR code.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unlink and show QR",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await httpClient.post("/api/v1/whatsapp-link/relink");
              setLink((l) => (l ? { ...l, connected: false, status: "connecting", qr: null } : l));
              setTimeout(load, 2500);
            } catch {
              setError("Couldn't unlink. Try again.");
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );

  const card = isDark ? "#121212" : "#F4F4F4";
  const ok = !!link?.connected;
  const dot = error ? theme.danger : ok ? "#16A34A" : link ? "#F59E0B" : theme.muted;

  return (
    <View style={{ marginBottom: 26 }}>
      <Text style={[s.label, { color: theme.muted }]}>ADMIN · WHATSAPP</Text>
      <View style={[s.card, { backgroundColor: card }]}>
        <View style={s.head}>
          <View style={[s.dot, { backgroundColor: dot }]} />
          <Text style={[s.title, { color: theme.text }]}>
            {link ? (ok ? "WhatsApp linked" : LABEL[link.status] || link.status) : "Checking…"}
          </Text>
        </View>
        <Text style={[s.note, { color: theme.textSecondary }]}>
          {ok
            ? "Sign-in codes and bookings go through WhatsApp. The login is saved in the database."
            : "Sign-in codes are going by text only until WhatsApp is linked."}
        </Text>

        {!ok && link?.qr ? (
          <View style={s.qrWrap}>
            <Image source={{ uri: link.qr.image }} style={s.qr} resizeMode="contain" />
            <Text style={[s.steps, { color: theme.text }]}>
              On the Pickars WhatsApp phone: WhatsApp → Settings → Linked devices → Link a device, then scan this code. It refreshes every ~20
              seconds.
            </Text>
          </View>
        ) : null}
        {!ok && link && !link.qr ? (
          <View style={s.wait}>
            <ActivityIndicator color={theme.text} />
            <Text style={[s.note, { color: theme.textSecondary, marginTop: 0 }]}>Waiting for a QR code from the server…</Text>
          </View>
        ) : null}

        {error ? <Text style={[s.note, { color: theme.danger }]}>{error}</Text> : null}

        <View style={s.actions}>
          <Pressable onPress={load} style={({ pressed }) => [s.btn, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}>
            <Text style={[s.btnText, { color: theme.text }]}>Refresh</Text>
          </Pressable>
          <Pressable
            onPress={relink}
            disabled={busy}
            style={({ pressed }) => [s.btn, { borderColor: theme.border, opacity: busy ? 0.5 : pressed ? 0.7 : 1 }]}
          >
            <Text style={[s.btnText, { color: theme.text }]}>{busy ? "Unlinking…" : "Link again"}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 11, fontFamily: "Lufga-Bold", letterSpacing: 1.2, marginBottom: 10, marginLeft: 4 },
  card: { borderRadius: 22, padding: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  title: { fontSize: 15, fontFamily: "Lufga-SemiBold" },
  note: { fontSize: 12, fontFamily: "Lufga-Regular", marginTop: 4, lineHeight: 17 },
  qrWrap: { alignItems: "center", marginTop: 14, gap: 10 },
  qr: { width: 240, height: 240, borderRadius: 12, backgroundColor: "#FFFFFF" },
  steps: { fontSize: 12.5, fontFamily: "Lufga-Regular", textAlign: "center", lineHeight: 18 },
  wait: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  btn: { flex: 1, borderWidth: 1, borderRadius: 999, paddingVertical: 10, alignItems: "center" },
  btnText: { fontSize: 13, fontFamily: "Lufga-Medium" },
});
