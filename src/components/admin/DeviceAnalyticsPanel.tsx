/**
 * Admin → Devices: compact Device & Version Analytics.
 *   OS split (iOS vs Android), top app versions and outdated versions for
 *   customers and drivers active in the chosen window. "Outdated" compares
 *   with the latest store version per platform, or a version you pick
 *   (e.g. 32.0.0) to track adoption of a release.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { RefreshCw, Smartphone } from "lucide-react-native";
import { AppText } from "@/components/texts/AppText";
import { Chip, Segmented } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { adminRewardsApi, type AudienceAnalytics, type DeviceAnalytics } from "@/services/api/rewards.api";
import { getErrorMessage } from "@/services/api/errors";

type Audience = "customers" | "drivers";
const DAYS = [30, 90, 365];

export function DeviceAnalyticsPanel() {
  const { theme, isDark } = useTheme();
  const [audience, setAudience] = useState<Audience>("customers");
  const [days, setDays] = useState(90);
  const [target, setTarget] = useState<string | null>(null);
  const [data, setData] = useState<DeviceAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await adminRewardsApi.deviceAnalytics({ days, target }));
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load device analytics."));
    } finally {
      setLoading(false);
    }
  }, [days, target]);

  useEffect(() => {
    load();
  }, [load]);

  const a: AudienceAnalytics | undefined = data?.[audience];
  const card = { backgroundColor: theme.surface, borderColor: theme.border };
  const track = isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.07)";
  const iosColor = isDark ? "#F5F5F5" : "#111111";
  const latestLabel = a ? (a.latest.ios === a.latest.android ? a.latest.ios : `iOS ${a.latest.ios} · Android ${a.latest.android}`) : "";
  const versionChoices = Array.from(new Set([...(a?.topVersions ?? []).map((v) => v.version)])).slice(0, 4);

  return (
    <View style={{ marginBottom: 26 }}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10, marginLeft: 4 }}>
        <AppText size={11} weight="bold" color={theme.muted} style={{ letterSpacing: 1.2, flex: 1 }}>
          DEVICE & VERSION ANALYTICS
        </AppText>
        <Pressable onPress={load} hitSlop={10} accessibilityRole="button" accessibilityLabel="Refresh analytics">
          <RefreshCw size={15} color={theme.muted} />
        </Pressable>
      </View>

      <View style={{ marginHorizontal: -12 }}>
        <Segmented
          options={[
            { key: "customers", label: "Customers" },
            { key: "drivers", label: "Drivers" },
          ]}
          value={audience}
          onChange={(k: Audience) => setAudience(k)}
        />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {DAYS.map((d) => (
          <Chip key={d} label={d === 365 ? "1 year" : `${d} days`} on={days === d} onPress={() => setDays(d)} />
        ))}
      </View>

      {loading && !data ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} />
      ) : error ? (
        <AppText size={13} color={theme.primary} style={{ marginTop: 16 }}>
          {error}
        </AppText>
      ) : a ? (
        <>
          {/* headline */}
          <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
            {[
              { label: "Active devices", value: a.total.toLocaleString() },
              { label: "Up to date", value: `${a.upToDate.share}%` },
              { label: "Outdated", value: a.outdated.count.toLocaleString(), warn: a.outdated.count > 0 },
            ].map((t) => (
              <View key={t.label} style={[{ flex: 1, borderRadius: 16, borderWidth: 1, padding: 12 }, card]}>
                <AppText size={20} weight="bold" color={t.warn ? theme.primary : theme.text}>
                  {t.value}
                </AppText>
                <AppText size={11.5} color={theme.muted} style={{ marginTop: 2 }}>
                  {t.label}
                </AppText>
              </View>
            ))}
          </View>

          {/* OS split */}
          <View style={[{ borderRadius: 18, borderWidth: 1, padding: 14, marginTop: 10 }, card]}>
            <AppText size={13} weight="semibold" color={theme.text}>
              OS split
            </AppText>
            <View style={{ flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", backgroundColor: track, marginTop: 10 }}>
              <View style={{ width: `${a.os.iosShare}%`, backgroundColor: iosColor }} />
              <View style={{ width: `${a.os.androidShare}%`, backgroundColor: theme.primary }} />
            </View>
            <View style={{ flexDirection: "row", marginTop: 8 }}>
              <Legend color={iosColor} label={`iOS ${a.os.iosShare}% (${a.os.ios})`} />
              <Legend color={theme.primary} label={`Android ${a.os.androidShare}% (${a.os.android})`} />
            </View>
          </View>

          {/* compare with */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12, alignItems: "center" }}>
            <AppText size={12} color={theme.muted}>
              Compare with:
            </AppText>
            <Chip label={`Latest (${latestLabel})`} on={!target} onPress={() => setTarget(null)} />
            {versionChoices.map((v) => (
              <Chip key={v} label={v} on={target === v} onPress={() => setTarget(v)} />
            ))}
          </View>

          {/* top versions */}
          <View style={[{ borderRadius: 18, borderWidth: 1, padding: 14, marginTop: 10 }, card]}>
            <AppText size={13} weight="semibold" color={theme.text} style={{ marginBottom: 6 }}>
              Top app versions
            </AppText>
            {a.topVersions.length === 0 ? (
              <AppText size={12.5} color={theme.muted}>
                No devices reported yet. Apps send details on sign in and app open (v32+).
              </AppText>
            ) : (
              a.topVersions.map((v) => {
                const isRef = v.version === (target || "") || (!target && (v.version === a.latest.ios || v.version === a.latest.android));
                return (
                  <View key={v.version} style={{ paddingVertical: 6 }}>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Smartphone size={13} color={theme.muted} />
                      <AppText size={13.5} weight={isRef ? "bold" : "medium"} color={theme.text} style={{ marginLeft: 6, flex: 1 }}>
                        {v.version}
                        {isRef ? "  ·  target" : ""}
                      </AppText>
                      <AppText size={12} color={theme.muted}>
                        {v.count} · {v.share}%
                      </AppText>
                    </View>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: track, marginTop: 6, overflow: "hidden" }}>
                      <View style={{ width: `${Math.max(2, v.share)}%`, height: 6, backgroundColor: isRef ? theme.success : theme.text }} />
                    </View>
                    <AppText size={11} color={theme.muted} style={{ marginTop: 3 }}>
                      iOS {v.ios} · Android {v.android}
                    </AppText>
                  </View>
                );
              })
            )}
          </View>

          {/* outdated */}
          <View style={[{ borderRadius: 18, borderWidth: 1, padding: 14, marginTop: 10 }, card]}>
            <AppText size={13} weight="semibold" color={theme.text}>
              Outdated versions
            </AppText>
            <AppText size={12} color={theme.muted} style={{ marginTop: 2, marginBottom: 6 }}>
              {a.outdated.count === 0
                ? `Everyone is on ${target || "the latest version"} or newer.`
                : `${a.outdated.count} device${a.outdated.count === 1 ? "" : "s"} (${a.outdated.share}%) below ${target || "the latest store version"}.`}
            </AppText>
            {a.outdated.versions.map((v) => (
              <View key={v.version} style={{ flexDirection: "row", paddingVertical: 4 }}>
                <AppText size={13} color={theme.text} style={{ flex: 1 }}>
                  {v.version}
                </AppText>
                <AppText size={13} weight="semibold" color={theme.primary}>
                  {v.count}
                </AppText>
              </View>
            ))}
            {a.unknownVersion > 0 && (
              <AppText size={11.5} color={theme.muted} style={{ marginTop: 6 }}>
                {a.unknownVersion} device(s) didn't report a version.
              </AppText>
            )}
          </View>
          {loading && <ActivityIndicator color={theme.primary} style={{ marginTop: 10 }} />}
        </>
      ) : null}
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginRight: 16 }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color, marginRight: 6 }} />
      <AppText size={12} color={theme.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}
