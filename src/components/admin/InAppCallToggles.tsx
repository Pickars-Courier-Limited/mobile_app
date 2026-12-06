import { themedSheet, tc, tbg, tbd } from "@/theme/themedSheet";
/**
 * Profile → Admin: switch in-app calling on/off for Android and iOS users.
 * Visible to the call-toggle admins only; the server re-checks the email.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, View } from "react-native";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import { appSettingsApi } from "@/services/api/appSettings.api";
import { applyInAppCallSettings, type InAppCallSwitches } from "@/services/calls/inAppCallSettings";

const ACCENT = "#FF0000";

export function InAppCallToggles() {
  const { isDark } = useTheme();
  const [value, setValue] = useState<InAppCallSwitches | null>(null);
  const [saving, setSaving] = useState<keyof InAppCallSwitches | null>(null);
  const [error, setError] = useState<string | null>(null);

  const c = {
    card: isDark ? "#121212" : "#F4F4F4",
    text: isDark ? "#FFFFFF" : "#111111",
    muted: isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)",
    line: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
  };

  const load = useCallback(async () => {
    try {
      const res = await appSettingsApi.getAdmin();
      setValue(res.inAppCalls);
      setError(res.canToggleInAppCalls ? null : "Your account can't change this.");
    } catch (e: any) {
      setError(
        e?.status === 404 || e?.response?.status === 404
          ? "The server is running an older version. Deploy the latest pickars-server and restart it."
          : "Couldn't load call settings. Reopen this screen to retry."
      );
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (key: keyof InAppCallSwitches, next: boolean) => {
    if (!value) return;
    const prev = value;
    setValue({ ...value, [key]: next }); // optimistic
    setSaving(key);
    setError(null);
    try {
      const res = await appSettingsApi.setInAppCalls({ [key]: next });
      setValue(res.inAppCalls);
      applyInAppCallSettings(res.inAppCalls);
    } catch (e: any) {
      setValue(prev);
      setError(e?.response?.status === 403 ? "Your account can't change this." : "Couldn't save. Try again.");
    } finally {
      setSaving(null);
    }
  };

  const Row = ({ k, label, hint }: { k: keyof InAppCallSwitches; label: string; hint: string }) => (
    <View style={[styles.row, { borderBottomColor: tbd(c.line, "line") }]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <AppText size={15} weight="semibold" color={tc(c.text)}>
          {label}
        </AppText>
        <AppText size={12} color={tc(c.muted)}>
          {hint}
        </AppText>
      </View>
      {saving === k ? (
        <ActivityIndicator color={tc(ACCENT)} />
      ) : (
        <Switch
          value={!!value?.[k]}
          onValueChange={(v) => toggle(k, v)}
          disabled={!value}
          trackColor={{ true: tc(ACCENT) }}
        />
      )}
    </View>
  );

  return (
    <View style={{ marginBottom: 26 }}>
      <AppText size={11} weight="bold" color={tc(c.muted)} style={styles.label}>
        ADMIN · IN-APP CALLS
      </AppText>
      <View style={[styles.card, { backgroundColor: tbg(c.card, "card") }]}>
        <Row k="android" label="In-app calls on Android" hint="Customers and riders on Android can call in the app" />
        <Row k="ios" label="In-app calls on iOS" hint="Customers and riders on iPhone can call in the app" />
        <AppText size={12} color={tc(error ? ACCENT : c.muted)} style={{ marginTop: 10 }}>
          {error ?? "When off, the call button dials the phone number instead. Applies to everyone within ~15 seconds."}
        </AppText>
      </View>
    </View>
  );
}

const styles = themedSheet({
  label: { letterSpacing: 1.2, marginBottom: 10, marginLeft: 4 },
  card: { borderRadius: 22, padding: 16 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
