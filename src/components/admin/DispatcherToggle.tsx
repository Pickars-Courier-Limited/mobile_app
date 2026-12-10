import { themedSheet, tc, tbg } from "@/theme/themedSheet";
/**
 * Profile → Admin: Dispatch active — on or off.
 * Drives GET /api/v1/notification/what-is-the-status → { active }, which the
 * home screen ("Get a Dispatch Rider" / "No Riders Available") and Ride
 * history ("Send Again") read. When off the server also refuses new bookings
 * (app + WhatsApp). Visible to the toggle admins only; the server re-checks.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Switch, View } from "react-native";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import { appSettingsApi } from "@/services/api/appSettings.api";

const ACCENT = "#FF0000";

export function DispatcherToggle() {
  const { isDark } = useTheme();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const c = {
    card: isDark ? "#121212" : "#F4F4F4",
    text: isDark ? "#FFFFFF" : "#111111",
    muted: isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)",
  };

  const load = useCallback(async () => {
    try {
      const res = await appSettingsApi.getAdmin();
      if (!res.dispatcher) {
        setError("The server is running an older version. Deploy the latest pickars-server and restart it.");
        return;
      }
      setEnabled(res.dispatcher.active !== false);
      setError(res.canToggleDispatcher ? null : "Your account can't change this.");
    } catch (e: any) {
      setError(
        e?.status === 404 || e?.response?.status === 404
          ? "The server is running an older version. Deploy the latest pickars-server and restart it."
          : "Couldn't load this setting. Reopen this screen to retry."
      );
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (next: boolean) => {
    if (enabled === null) return;
    const prev = enabled;
    setEnabled(next); // optimistic
    setSaving(true);
    setError(null);
    try {
      const res = await appSettingsApi.setDispatcher(next);
      setEnabled(res.dispatcher.active !== false);
    } catch (e: any) {
      setEnabled(prev);
      setError(e?.response?.status === 403 || e?.status === 403 ? "Your account can't change this." : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ marginBottom: 26 }}>
      <AppText size={11} weight="bold" color={tc(c.muted)} style={styles.label}>
        ADMIN · DISPATCH
      </AppText>
      <View style={[styles.card, { backgroundColor: tbg(c.card, "card") }]}>
        <View style={styles.row}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <AppText size={15} weight="semibold" color={tc(c.text)}>
              Dispatch active
            </AppText>
            <AppText size={12} color={tc(c.muted)}>
              {enabled === null ? "Loading…" : enabled ? "On — customers can get a dispatch rider" : "Off — customers see \"No Riders Available\""}
            </AppText>
          </View>
          {saving ? (
            <ActivityIndicator color={tc(ACCENT)} />
          ) : (
            <Switch
              value={!!enabled}
              onValueChange={toggle}
              disabled={enabled === null}
              trackColor={{ true: tc(ACCENT) }}
              accessibilityLabel="Dispatch active"
            />
          )}
        </View>
        <AppText size={12} color={tc(error ? ACCENT : c.muted)} style={{ marginTop: 10 }}>
          {error ??
            "When off, the app shows \"No Riders Available\", Send Again is disabled and new bookings are refused (app and WhatsApp). Rides already booked carry on. Applies within ~15 seconds."}
        </AppText>
      </View>
    </View>
  );
}

const styles = themedSheet({
  label: { letterSpacing: 1.2, marginBottom: 10, marginLeft: 4 },
  card: { borderRadius: 22, padding: 16 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
});
