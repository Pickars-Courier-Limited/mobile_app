/**
 * "When's your birthday?" One light question, asked once after the 3rd
 * delivery (server decides via `ask`). Day + month only. On the day the
 * customer gets a push and a one-day delivery discount code.
 * Also opened from Settings → Birthday to set or change it.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/contexts/ThemeContext";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { birthdayApi, type BirthdayStatus } from "@/services/api/birthday.api";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const daysIn = (m: number) => new Date(2024, m, 0).getDate(); // leap year so 29 Feb is allowed

export function BirthdaySheet({
  visible,
  onClose,
  initial,
  offer,
  onSaved,
  promptMode,
}: {
  visible: boolean;
  onClose: () => void;
  initial?: { day: number; month: number } | null;
  offer?: { percent: number; maxDiscount: number };
  onSaved?: (s: BirthdayStatus) => void;
  /** The one-time ask: "Not now" stops future asks. */
  promptMode?: boolean;
}) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState<number | null>(initial?.month ?? null);
  const [day, setDay] = useState<number | null>(initial?.day ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setMonth(initial?.month ?? null);
      setDay(initial?.day ?? null);
      setError(null);
    }
  }, [visible, initial?.day, initial?.month]);

  useEffect(() => {
    if (month && day && day > daysIn(month)) setDay(null);
  }, [month, day]);

  const sheet = isDark ? theme.surface : "#FFFFFF";
  const chip = isDark ? "rgba(255,255,255,0.07)" : "#F4F4F5";
  const ink = isDark ? "#FFFFFF" : "#111111";
  const onInk = isDark ? "#0F0F10" : "#FFFFFF";

  const save = async () => {
    if (!day || !month) return;
    setBusy(true);
    setError(null);
    try {
      const s = await birthdayApi.save(day, month);
      onSaved?.(s);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message || "Couldn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const notNow = async () => {
    onClose();
    if (promptMode) birthdayApi.dismiss().catch(() => undefined);
  };

  const pct = offer?.percent ?? 20;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={notNow}>
      <View style={s.wrap}>
      <BlurBackdrop onPress={notNow} />
      <View style={[s.sheet, { backgroundColor: sheet, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={[s.grab, { backgroundColor: theme.border }]} />
        <Text style={s.emoji}>🎂</Text>
        <Text style={[s.title, { color: theme.text }]}>When's your birthday?</Text>
        <Text style={[s.sub, { color: theme.textSecondary }]}>
          We'll send you a little treat on the day: {pct}% off your deliveries
          {offer?.maxDiscount ? ` (up to ₦${offer.maxDiscount.toLocaleString("en-NG")})` : ""}.
        </Text>

        <Text style={[s.label, { color: theme.textSecondary }]}>Month</Text>
        <View style={s.grid}>
          {MONTHS.map((m, i) => {
            const on = month === i + 1;
            return (
              <Pressable
                key={m}
                onPress={() => setMonth(i + 1)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[s.month, { backgroundColor: on ? ink : chip }]}
              >
                <Text style={[s.chipText, { color: on ? onInk : theme.text }]}>{m}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[s.label, { color: theme.textSecondary }]}>Day</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
          {Array.from({ length: month ? daysIn(month) : 31 }, (_, i) => i + 1).map((d) => {
            const on = day === d;
            return (
              <Pressable
                key={d}
                onPress={() => setDay(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[s.day, { backgroundColor: on ? ink : chip }]}
              >
                <Text style={[s.chipText, { color: on ? onInk : theme.text }]}>{d}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={[s.fine, { color: theme.muted }]}>Just the day and month. We never ask for your year.</Text>
        {error ? <Text style={[s.fine, { color: theme.danger }]}>{error}</Text> : null}

        <Pressable
          onPress={save}
          disabled={!day || !month || busy}
          accessibilityRole="button"
          style={({ pressed }) => [s.primary, { backgroundColor: ink, opacity: !day || !month || busy ? 0.4 : pressed ? 0.85 : 1 }]}
        >
          <Text style={[s.primaryText, { color: onInk }]}>
            {busy ? "Saving…" : day && month ? `Save ${day} ${MONTHS[month - 1]}` : "Pick your birthday"}
          </Text>
        </Pressable>
        <Pressable onPress={notNow} accessibilityRole="button" style={s.secondary}>
          <Text style={[s.secondaryText, { color: theme.textSecondary }]}>{promptMode ? "Not now" : "Cancel"}</Text>
        </Pressable>
      </View>
      </View>
    </Modal>
  );
}

/** Mount once on Home: asks after the 3rd delivery, only once. */
export function BirthdayPrompt() {
  const [status, setStatus] = useState<BirthdayStatus | null>(null);
  const [open, setOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      const t = setTimeout(() => {
        birthdayApi
          .status()
          .then((s) => {
            if (!live) return;
            setStatus(s);
            if (s.ask) setOpen(true);
          })
          .catch(() => undefined);
      }, 1500); // let Home settle first
      return () => {
        live = false;
        clearTimeout(t);
      };
    }, [])
  );

  return (
    <BirthdaySheet
      visible={open}
      promptMode
      offer={status?.offer}
      onClose={() => setOpen(false)}
      onSaved={setStatus}
    />
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 14 },
  emoji: { fontSize: 40, textAlign: "center" },
  title: { fontSize: 22, fontFamily: "Lufga-SemiBold", textAlign: "center", marginTop: 6 },
  sub: { fontSize: 14, lineHeight: 20, fontFamily: "Lufga-Regular", textAlign: "center", marginTop: 6, marginBottom: 18, paddingHorizontal: 10 },
  label: { fontSize: 12, fontFamily: "Lufga-Medium", marginBottom: 8, marginLeft: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  month: { width: "22.5%", flexGrow: 1, paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  days: { gap: 8, paddingBottom: 4 },
  day: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  chipText: { fontSize: 14, fontFamily: "Lufga-Medium" },
  fine: { fontSize: 12, fontFamily: "Lufga-Regular", textAlign: "center", marginTop: 12 },
  primary: { borderRadius: 999, paddingVertical: 16, alignItems: "center", marginTop: 14 },
  primaryText: { fontSize: 16, fontFamily: "Lufga-SemiBold" },
  secondary: { paddingVertical: 12, alignItems: "center" },
  secondaryText: { fontSize: 14, fontFamily: "Lufga-Medium" },
});
