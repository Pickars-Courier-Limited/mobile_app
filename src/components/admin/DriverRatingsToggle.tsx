import { themedSheet, tc, tbg } from "@/theme/themedSheet";
/**
 * Admin → Push & settings: "Show driver ratings to customers".
 * On (default): the rider profile card shows the rider's stars. Off: the
 * server leaves ratings out for customers. Riders still rate customers and
 * customers can still rate riders. Visible to the toggle admins; the server
 * re-checks the email.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Switch, View } from "react-native";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import { appSettingsApi } from "@/services/api/appSettings.api";

const ACCENT = "#FF0000";

export function DriverRatingsToggle() {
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
      if (!res.driverRatings) {
        setError("The server is running an older version. Deploy the latest pickars-server and restart it.");
        return;
      }
      setEnabled(res.driverRatings.visible !== false);
      setError(res.canToggleDriverRatings ? null : "Your account can't change this.");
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
      const res = await appSettingsApi.setDriverRatingsVisible(next);
      setEnabled(res.driverRatings.visible !== false);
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
        ADMIN · DRIVER RATINGS
      </AppText>
      <View style={[styles.card, { backgroundColor: tbg(c.card, "card") }]}>
        <View style={styles.row}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <AppText size={15} weight="semibold" color={tc(c.text)}>
              Show driver ratings to customers
            </AppText>
            <AppText size={12} color={tc(c.muted)}>
              {enabled === null ? "Loading…" : enabled ? "On — customers see riders' star ratings" : "Off — ratings are hidden from customers"}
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
              accessibilityLabel="Show driver ratings to customers"
            />
          )}
        </View>
        <AppText size={12} color={tc(error ? ACCENT : c.muted)} style={{ marginTop: 10 }}>
          {error ??
            "Turn off to hide riders\u2019 star ratings from customers (e.g. while new riders build up reviews). Ratings are still collected. Applies within ~15 seconds."}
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
