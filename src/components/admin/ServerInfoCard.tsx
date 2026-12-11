/**
 * Admin → Push & settings: which server this app talks to. Shows the app's
 * base URL, and what the server itself reports: the address that answered,
 * environment, git commit and when it started. Handy to confirm a deploy.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTheme } from "@/contexts/ThemeContext";
import { BaseUrl, PRODUCTION_API_URL_FOR_ADMIN } from "@/config/env";
import { appSettingsApi } from "@/services/api/appSettings.api";

type Info = { url: string; env: string; commit: string | null; startedAt: string; node: string };

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

export function ServerInfoCard() {
  const { theme, isDark } = useTheme();
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res: any = await appSettingsApi.getAdmin();
      if (res.server) setInfo(res.server);
      else setError("This server is an older version (it doesn't report its details yet).");
    } catch {
      setError("Couldn't reach the server.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const card = isDark ? "#121212" : "#F4F4F4";
  const live = BaseUrl.replace(/\/$/, "") === PRODUCTION_API_URL_FOR_ADMIN.replace(/\/$/, "");

  const Line = ({ k, v }: { k: string; v: string }) => (
    <View style={s.line}>
      <Text style={[s.k, { color: theme.textSecondary }]}>{k}</Text>
      <Text style={[s.v, { color: theme.text }]} numberOfLines={2} selectable>
        {v}
      </Text>
    </View>
  );

  return (
    <View style={{ marginBottom: 26 }}>
      <Text style={[s.label, { color: theme.muted }]}>ADMIN · SERVER</Text>
      <View style={[s.card, { backgroundColor: card }]}>
        <View style={s.head}>
          <View style={[s.dot, { backgroundColor: error ? theme.danger : info ? "#16A34A" : theme.muted }]} />
          <Text style={[s.title, { color: theme.text }]}>{live ? "Live server" : "Not the live server"}</Text>
        </View>
        <Line k="Base URL" v={BaseUrl} />
        {!live ? <Line k="Live URL" v={PRODUCTION_API_URL_FOR_ADMIN} /> : null}
        {info ? (
          <>
            <Line k="Answered by" v={info.url} />
            <Line k="Environment" v={info.env} />
            <Line k="Commit" v={info.commit || "unknown"} />
            <Line k="Started" v={`${new Date(info.startedAt).toLocaleString()} (${ago(info.startedAt)})`} />
          </>
        ) : null}
        {error ? <Text style={[s.note, { color: theme.danger }]}>{error}</Text> : null}
        <View style={s.actions}>
          <Pressable
            onPress={async () => {
              await Clipboard.setStringAsync(BaseUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            style={[s.btn, { borderColor: theme.border }]}
            accessibilityRole="button"
          >
            <Text style={[s.btnText, { color: theme.text }]}>{copied ? "Copied" : "Copy URL"}</Text>
          </Pressable>
          <Pressable onPress={load} style={[s.btn, { borderColor: theme.border }]} accessibilityRole="button">
            <Text style={[s.btnText, { color: theme.text }]}>Refresh</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 11, fontFamily: "Lufga-Bold", letterSpacing: 1.2, marginBottom: 10, marginLeft: 4 },
  card: { borderRadius: 22, padding: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  title: { fontSize: 15, fontFamily: "Lufga-SemiBold" },
  line: { flexDirection: "row", paddingVertical: 6, gap: 12 },
  k: { width: 96, fontSize: 13, fontFamily: "Lufga-Regular" },
  v: { flex: 1, fontSize: 13, fontFamily: "Lufga-Medium" },
  note: { fontSize: 12, fontFamily: "Lufga-Regular", marginTop: 8 },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  btn: { flex: 1, borderWidth: 1, borderRadius: 999, paddingVertical: 10, alignItems: "center" },
  btnText: { fontSize: 13, fontFamily: "Lufga-Medium" },
});
