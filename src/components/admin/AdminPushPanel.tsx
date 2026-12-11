import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import {
  adminPushApi,
  type PushDeviceRow,
  type PushStats,
} from "@/services/api/adminPush.api";

const ACCENT = "#FF0000";
const SUCCESS = "#16A34A";
const DANGER = "#FF0000";
const MONO = Platform.select({ ios: "Courier", android: "monospace", default: "monospace" });

type Mode = "all" | "selected" | "user";
type Filter = "all" | "signedIn" | "anonymous";

const MODES: { key: Mode; label: string }[] = [
  { key: "all", label: "All devices" },
  { key: "selected", label: "Selected" },
  { key: "user", label: "By email/ID" },
];

const shortToken = (t: string) => {
  const inner = t.replace(/^ExponentPushToken\[|\]$/g, "");
  return inner.length > 14 ? `${inner.slice(0, 6)}…${inner.slice(-6)}` : inner;
};

const timeAgo = (iso: string | null) => {
  if (!iso) return "";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
};

/**
 * Admin Push Notifications — Profile page, whitelisted admins only.
 * Lists every registered device (with its user when signed in) and sends an
 * Expo push to all devices, the selected devices, or one user by email / ID.
 */
export function AdminPushPanel() {
  const { isDark } = useTheme();
  const [mode, setMode] = useState<Mode>("selected");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [devices, setDevices] = useState<PushDeviceRow[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showAllRows, setShowAllRows] = useState(false);
  const [stats, setStats] = useState<PushStats | null>(null);

  const [recipient, setRecipient] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [dataText, setDataText] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const c = {
    card: isDark ? "#121212" : "#F4F4F4",
    text: isDark ? "#FFFFFF" : "#111111",
    muted: isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)",
    input: isDark ? "#121212" : "rgba(23,20,15,0.04)",
    line: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
  };

  const loadDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const [rows, s] = await Promise.all([adminPushApi.devices(), adminPushApi.stats()]);
      setDevices(rows);
      setStats(s);
    } catch (err: any) {
      setResult({ ok: false, text: err?.response?.data?.message || "Couldn't load devices." });
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (filter === "signedIn" && !d.user) return false;
      if (filter === "anonymous" && d.user) return false;
      if (!q) return true;
      return [d.token, d.user?.name, d.user?.email, d.user?.phoneNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [devices, filter, search]);

  const rows = showAllRows ? visible : visible.slice(0, 25);
  const allVisibleSelected = visible.length > 0 && visible.every((d) => selected.has(d.token));

  const toggle = (token: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(token) ? next.delete(token) : next.add(token);
      return next;
    });

  const toggleAllVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((d) => next.delete(d.token));
      else visible.forEach((d) => next.add(d.token));
      return next;
    });

  const shareToken = (d: PushDeviceRow) =>
    Share.share({ message: d.token }).catch(() => undefined);

  const parseData = (): { data?: Record<string, unknown>; error?: string } => {
    if (!dataText.trim()) return {};
    try {
      const parsed = JSON.parse(dataText);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      return { data: parsed };
    } catch {
      return { error: 'Data must be a JSON object, e.g. {"screen":"home"}' };
    }
  };

  const send = async () => {
    setResult(null);
    if (!title.trim() || !body.trim()) {
      return setResult({ ok: false, text: "Title and message are required." });
    }
    if (mode === "selected" && selected.size === 0) {
      return setResult({ ok: false, text: "Select at least one device from the list." });
    }
    if (mode === "user" && !recipient.trim()) {
      return setResult({ ok: false, text: "Enter the user's email or ID." });
    }
    const { data, error } = parseData();
    if (error) return setResult({ ok: false, text: error });

    setSending(true);
    try {
      const input = { title: title.trim(), body: body.trim(), data };
      const res =
        mode === "all"
          ? await adminPushApi.broadcast(input)
          : mode === "selected"
          ? await adminPushApi.sendToTokens([...selected], input)
          : await adminPushApi.sendToUser(recipient.trim(), input);
      setResult({ ok: true, text: res.message });
      loadDevices();
    } catch (err: any) {
      setResult({ ok: false, text: err?.response?.data?.message || err?.message || "Failed to send." });
    } finally {
      setSending(false);
    }
  };

  const sendLabel =
    mode === "all"
      ? `Send to all ${stats?.devices ?? ""} devices`.replace("  ", " ")
      : mode === "selected"
      ? `Send to ${selected.size} selected`
      : "Send to user";

  const input = (
    value: string,
    onChange: (v: string) => void,
    placeholder: string,
    opts: { multiline?: boolean; mono?: boolean; plain?: boolean } = {}
  ) => (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={tc(c.muted)}
      multiline={opts.multiline}
      autoCapitalize={opts.plain || opts.mono ? "none" : "sentences"}
      autoCorrect={!opts.plain && !opts.mono}
      style={[[{ fontFamily: "Lufga-Regular" }, [
        styles.input,
        { backgroundColor: tbg(c.input, "input"), color: tc(c.text, "text"), borderWidth: 1, borderColor: isDark ? "#FFFFFF45" : "#66666645" },
        opts.multiline && styles.multiline,
        opts.mono && { fontFamily: MONO, fontSize: 13 },
      ]], { letterSpacing: 0 }]}
    />
  );

  const chip = (active: boolean, label: string, onPress: () => void, key?: string) => (
    <Pressable
      key={key ?? label}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: tbg(active ? ACCENT : c.input, "c.input")}]}
    >
      <AppText size={12} weight="semibold" color={tc(active ? "#fff" : c.text)}>
        {label}
      </AppText>
    </Pressable>
  );

  return (
    <View style={{ marginBottom: 26 }}>
      <AppText size={11} weight="bold" color={tc(c.muted)} style={[styles.sectionLabel, { fontFamily: MONO }]}>
        ADMIN · PUSH NOTIFICATIONS
      </AppText>

      {/* ---------- Compose ---------- */}
      <View style={[styles.card, { backgroundColor: tbg(c.card, "card") }]}>
        <AppText size={15} weight="bold" color={tc(c.text)} style={{ marginBottom: 10 }}>
          Send notification
        </AppText>

        <View style={[styles.segment, { backgroundColor: tbg(c.input, "input") }]}>
          {MODES.map((m) => (
            <Pressable
              key={m.key}
              onPress={() => setMode(m.key)}
              style={[styles.segmentItem, mode === m.key && { backgroundColor: tbg(ACCENT, "ACCENT") }]}
            >
              <AppText size={12} weight="semibold" color={tc(mode === m.key ? "#fff" : c.text)}>
                {m.label}
              </AppText>
            </Pressable>
          ))}
        </View>

        {mode === "selected" && (
          <AppText size={12} color={tc(c.muted)} style={{ marginBottom: 10 }}>
            {selected.size === 0
              ? "Tick devices in the list above."
              : `${selected.size} device${selected.size === 1 ? "" : "s"} selected.`}
          </AppText>
        )}
        {mode === "user" && input(recipient, setRecipient, "User email or ID", { plain: true })}
        {input(title, setTitle, "Title")}
        {input(body, setBody, "Message", { multiline: true })}
        {input(dataText, setDataText, 'Optional data (JSON), e.g. {"screen":"home"}', {
          multiline: true,
          mono: true,
        })}

        {result && (
          <AppText size={13} color={tc(result.ok ? SUCCESS : DANGER)} style={{ marginBottom: 10 }}>
            {result.text}
          </AppText>
        )}

        <Pressable
          onPress={send}
          disabled={sending}
          style={({ pressed }) => [styles.button, { opacity: sending || pressed ? 0.7 : 1 }]}
        >
          {sending ? (
            <ActivityIndicator color={tc("#fff")} />
          ) : (
            <AppText size={15} weight="semibold" color={tc("#fff")}>
              {sendLabel}
            </AppText>
          )}
        </Pressable>
      </View>

      {/* ---------- Devices ---------- */}
      <View style={[styles.card, { backgroundColor: tbg(c.card, "card"), marginTop: 12 }]}>
        <View style={styles.rowBetween}>
          <AppText size={15} weight="bold" color={tc(c.text)}>
            Registered devices
          </AppText>
          <Pressable onPress={loadDevices} hitSlop={10}>
            <AppText size={13} weight="semibold" color={tc(ACCENT)}>
              {loadingDevices ? "Loading…" : "Refresh"}
            </AppText>
          </Pressable>
        </View>
        {stats && (
          <AppText size={12} color={tc(c.muted)} style={{ marginTop: 4, marginBottom: 12 }}>
            {stats.devices} total · {stats.linkedDevices} signed in · {stats.anonymousDevices} anonymous
          </AppText>
        )}

        {input(search, setSearch, "Search name, email, phone or token", { plain: true })}

        <View style={styles.chipRow}>
          {chip(filter === "all", "All", () => setFilter("all"))}
          {chip(filter === "signedIn", "Signed in", () => setFilter("signedIn"))}
          {chip(filter === "anonymous", "Anonymous", () => setFilter("anonymous"))}
        </View>

        <Pressable onPress={toggleAllVisible} style={[styles.selectAll, { borderColor: tbd(c.line, "line") }]}>
          <Checkbox checked={allVisibleSelected} muted={c.muted} />
          <AppText size={13} weight="semibold" color={tc(c.text)} style={{ flex: 1 }}>
            Select all {visible.length} shown
          </AppText>
          {selected.size > 0 && (
            <Pressable onPress={() => setSelected(new Set())} hitSlop={8}>
              <AppText size={12} color={tc(ACCENT)}>
                Clear ({selected.size})
              </AppText>
            </Pressable>
          )}
        </Pressable>

        {loadingDevices && devices.length === 0 ? (
          <ActivityIndicator color={tc(ACCENT)} style={{ marginVertical: 20 }} />
        ) : visible.length === 0 ? (
          <AppText size={13} color={tc(c.muted)} style={{ paddingVertical: 16, textAlign: "center" }}>
            No devices match.
          </AppText>
        ) : (
          rows.map((d) => {
            const isOn = selected.has(d.token);
            return (
              <Pressable
                key={d.token}
                onPress={() => toggle(d.token)}
                style={[styles.deviceRow, { borderColor: tbd(c.line, "line") }]}
              >
                <Checkbox checked={isOn} muted={c.muted} />
                <View style={{ flex: 1 }}>
                  <AppText size={14} weight="semibold" color={tc(c.text)} numberOfLines={1}>
                    {d.user ? d.user.name || d.user.email || "Unnamed user" : "Anonymous device"}
                  </AppText>
                  {d.user && (
                    <AppText size={12} color={tc(c.muted)} numberOfLines={1}>
                      {[d.user.email, d.user.phoneNumber].filter(Boolean).join(" · ")}
                    </AppText>
                  )}
                  <AppText size={11} color={tc(c.muted)} style={{ fontFamily: MONO, marginTop: 2 }}>
                    {d.platform.toUpperCase()} · {shortToken(d.token)}
                    {d.lastSeenAt ? ` · ${timeAgo(d.lastSeenAt)}` : ""}
                  </AppText>
                </View>
                <Pressable onPress={() => shareToken(d)} hitSlop={8} style={{ paddingLeft: 8 }}>
                  <AppText size={12} weight="semibold" color={tc(ACCENT)}>
                    Copy
                  </AppText>
                </Pressable>
              </Pressable>
            );
          })
        )}

        {visible.length > 25 && (
          <Pressable onPress={() => setShowAllRows((v) => !v)} style={{ paddingTop: 12 }}>
            <AppText size={13} weight="semibold" color={tc(ACCENT)} style={{ textAlign: "center" }}>
              {showAllRows ? "Show fewer" : `Show all ${visible.length}`}
            </AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Checkbox({ checked, muted }: { checked: boolean; muted: string }) {
  return (
    <View
      style={[
        styles.checkbox,
        checked ? { backgroundColor: tbg(ACCENT, "ACCENT"), borderColor: tbd(ACCENT, "ACCENT") } : { borderColor: tbd(muted, "muted") },
      ]}
    >
      {checked && (
        <AppText size={12} weight="bold" color={tc("#fff")}>
          ✓
        </AppText>
      )}
    </View>
  );
}

const styles = themedSheet({
  sectionLabel: { letterSpacing: 1.5, marginBottom: 10, paddingHorizontal: 4 },
  card: { borderRadius: 22, padding: 16 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  chipRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  selectAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  deviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  segment: { flexDirection: "row", borderRadius: 12, padding: 4, marginBottom: 12 },
  segmentItem: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
  input: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 10,
  },
  multiline: { minHeight: 80, textAlignVertical: "top" },
  button: {
    backgroundColor: ACCENT,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 4,
  },
});
