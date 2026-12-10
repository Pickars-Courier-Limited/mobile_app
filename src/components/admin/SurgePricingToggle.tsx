import { themedSheet, tc, tbg } from "@/theme/themedSheet";
/**
 * Admin → Push & settings: "Surge pricing".
 * On: every new quote and booking (app + WhatsApp) is priced at the surge
 * multiplier (× 1.45); customers see a SURGE banner and can still book.
 * Off (default): normal fares. Saved on pickars-server; the server re-checks
 * the admin email and re-prices every booking itself.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Switch, View } from "react-native";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import { appSettingsApi } from "@/services/api/appSettings.api";

const ACCENT = "#FF0000";

export function SurgePricingToggle() {
  const { isDark } = useTheme();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [multiplier, setMultiplier] = useState(1.45);
  const pct = Math.round((multiplier - 1) * 100);

  const c = {
    card: isDark ? "#121212" : "#F4F4F4",
    text: isDark ? "#FFFFFF" : "#111111",
    muted: isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)",
  };

  const load = useCallback(async () => {
    try {
      const res = await appSettingsApi.getAdmin();
      if (!res.surge) {
        setError("The server is running an older version. Deploy the latest pickars-server and restart it.");
        return;
      }
      setEnabled(res.surge.active === true);
      if (res.surge.multiplier) setMultiplier(res.surge.multiplier);
      setError(res.canToggleSurge ? null : "Your account can't change this.");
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
      const res = await appSettingsApi.setSurgePricing(next);
      setEnabled(res.surge.active === true);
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
        ADMIN · SURGE PRICING
      </AppText>
      <View style={[styles.card, { backgroundColor: tbg(c.card, "card") }]}>
        <View style={styles.row}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <AppText size={15} weight="semibold" color={tc(c.text)}>
              Surge pricing
            </AppText>
            <AppText size={12} color={tc(c.muted)}>
              {enabled === null ? "Loading…" : enabled ? `On — fares are ${pct}% over base` : "Off — normal fares"}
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
              accessibilityLabel="Surge pricing"
            />
          )}
        </View>
        <AppText size={12} color={tc(error ? ACCENT : c.muted)} style={{ marginTop: 10 }}>
          {error ??
            `Turn on at peak demand (rain, rush hour, few riders online). New quotes and bookings — in the app and on WhatsApp — are priced ${pct}% higher and customers see a SURGE banner; booking stays open. Rides already booked keep their price.`}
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
