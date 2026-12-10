/**
 * Settings → Devices: every phone this account is signed in on, with
 * "Sign out" per device and "Sign out of all other devices". A signed-out
 * phone stops getting calls, notifications and Live Activities, and is sent
 * back to the sign-in screen the next time it talks to the server.
 */
import React, { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Smartphone, TabletSmartphone } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { AppText } from "@/components/texts/AppText";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import { Group, PillButton, Row, ScreenHeader } from "@/components/ui/kit";
import { devicesApi, type SignedInDevice } from "@/services/api/devices.api";

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 600) return "Active now";
  if (s < 3600) return `Active ${Math.round(s / 60)} min ago`;
  if (s < 86400) return `Active ${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d < 30 ? `Active ${d} day${d === 1 ? "" : "s"} ago` : `Active ${new Date(iso).toLocaleDateString()}`;
};

const title = (d: SignedInDevice) =>
  d.name || d.model || (d.platform === "ios" ? "iPhone" : d.platform === "android" ? "Android phone" : "Unknown device");

const detail = (d: SignedInDevice) =>
  [d.name && d.model ? d.model : null, d.platform === "ios" ? "iOS" : d.platform === "android" ? "Android" : null, d.appVersion ? `v${d.appVersion}` : null]
    .filter(Boolean)
    .join(" · ");

export default function DevicesScreen() {
  const { theme } = useTheme();
  const { logout } = useAuth();
  const [devices, setDevices] = useState<SignedInDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirm, setConfirm] = useState<SignedInDevice | "others" | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDevices(await devicesApi.list());
      setError(null);
    } catch {
      setError("Couldn't load your devices. Pull down to try again.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const current = devices?.find((d) => d.current);
  const others = devices?.filter((d) => !d.current && !d.signedOutAt) ?? [];
  const past = devices?.filter((d) => !d.current && d.signedOutAt) ?? [];
  const when = (iso: string) => {
    const t = new Date(iso);
    return `${t.toLocaleDateString(undefined, { day: "numeric", month: "short" })}, ${t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  };
  const ic = (d: SignedInDevice) =>
    d.platform === "android" ? (
      <TabletSmartphone size={19} color={theme.textSecondary} strokeWidth={1.8} />
    ) : (
      <Smartphone size={19} color={theme.textSecondary} strokeWidth={1.8} />
    );

  const runConfirm = async () => {
    const target = confirm;
    setConfirm(null);
    if (!target) return;
    setBusy(true);
    try {
      if (target === "others") await devicesApi.signOutOthers();
      else if (target.current) return void (await logout());
      else await devicesApi.signOut(target.id);
      await load();
    } catch {
      setError("That didn't work. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[s.screen, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Devices" />
      <ScrollView
        contentContainerStyle={s.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <AppText style={[s.intro, { color: theme.textSecondary }]}>
          Your Pickars account stays signed in on one phone at a time. Signing in on a new phone signs the others out, and calls and delivery updates follow you there.
        </AppText>

        {error ? <AppText style={[s.error, { color: theme.danger }]}>{error}</AppText> : null}

        {devices === null && !error ? <ActivityIndicator style={{ marginTop: 32 }} color={theme.textSecondary} /> : null}

        {current ? (
          <Group title="This device" index={0}>
            <Row icon={ic(current)} label={title(current)} description={detail(current) || "Signed in now"} value="This phone" />
          </Group>
        ) : null}

        {devices && others.length ? (
          <Group title="Other devices" index={1}>
            {others.map((d) => (
              <Row
                key={d.id}
                icon={ic(d)}
                label={title(d)}
                description={[detail(d), ago(d.lastSeenAt)].filter(Boolean).join("\n")}
                value="Sign out"
                danger
                disabled={busy}
                onPress={() => setConfirm(d)}
              />
            ))}
          </Group>
        ) : null}

        {past.length ? (
          <Group title="Signed out" index={2}>
            {past.map((d) => (
              <Row
                key={d.id}
                icon={ic(d)}
                label={title(d)}
                description={[
                  detail(d),
                  `${d.signedOutReason === "signed_in_elsewhere" ? "Signed out when you signed in on another phone" : "Signed out"} · ${when(d.signedOutAt as string)}`,
                ]
                  .filter(Boolean)
                  .join("\n")}
                value="Signed out"
              />
            ))}
          </Group>
        ) : null}

        {devices && !others.length && !past.length && !error ? (
          <AppText style={[s.intro, { color: theme.textSecondary, marginTop: 8 }]}>No other phones have used your account.</AppText>
        ) : null}

        {others.length > 1 ? (
          <PillButton title="Sign out of all other devices" variant="danger" loading={busy} onPress={() => setConfirm("others")} style={{ marginTop: 8 }} />
        ) : null}
      </ScrollView>

      <BottomPrompt
        visible={confirm !== null}
        onRequestClose={() => setConfirm(null)}
        eyebrow="SIGN OUT"
        title={
          confirm === "others"
            ? `Sign out of ${others.length} other devices?`
            : confirm
              ? `Sign out of ${title(confirm)}?`
              : ""
        }
        message="That phone will stop getting calls and delivery updates, and will need your phone number and a code to sign in again."
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        danger
        onConfirm={runConfirm}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48 },
  intro: { fontSize: 13, lineHeight: 19, marginBottom: 14, marginHorizontal: 4 },
  error: { fontSize: 13, marginBottom: 12, marginHorizontal: 4 },
});
