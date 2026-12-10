/**
 * Shown on a finished (delivered / cancelled) ride INSTEAD of message & call:
 *   Report ride · Rate & review (delivered only) · Support
 * Chat and calls are closed on the server once a ride ends.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import { SupportComposeSheet } from "@/components/support/SupportComposeSheet";
import { RateReviewSheet } from "@/components/rides/RateReviewSheet";
import { reviewApi, type ReviewState, type SupportCategory } from "@/services/api/support.api";

export function PostRideActions({
  rideId,
  completed,
  peerName,
  trackingCode,
  onDark,
}: {
  rideId: string;
  /** Delivered (rating allowed). Cancelled rides only get Report / Support. */
  completed: boolean;
  peerName?: string;
  trackingCode?: string | null;
  /** Sits on a dark card (white text) in both themes. */
  onDark?: boolean;
}) {
  const { theme } = useTheme();
  const router = useRouter();
  const [compose, setCompose] = useState<SupportCategory | null>(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [review, setReview] = useState<ReviewState | null>(null);

  const refresh = useCallback(() => {
    if (!rideId || !completed) return;
    reviewApi.get(rideId).then(setReview).catch(() => undefined);
  }, [rideId, completed]);
  useEffect(refresh, [refresh]);

  const fg = onDark ? "#FFFFFF" : theme.text;
  const sub = onDark ? "rgba(255,255,255,0.68)" : theme.muted;
  // Theme surfaces: white / #121212 buttons on the light / dark ride card.
  const bg = onDark ? "rgba(255,255,255,0.10)" : theme.surface;
  const border = onDark ? "rgba(255,255,255,0.14)" : theme.border;

  const rated = review?.mine;
  const actions: { key: string; icon: any; label: string; hint?: string; onPress: () => void }[] = [
    { key: "report", icon: "flag-outline", label: "Report ride", onPress: () => setCompose("report_ride") },
    ...(completed
      ? [
          {
            key: "rate",
            icon: rated ? "star" : "star-outline",
            label: rated ? `Rated ${rated.rating}★` : "Rate & review",
            hint: rated ? "Locked" : undefined,
            onPress: () => setRateOpen(true),
          },
        ]
      : []),
    { key: "support", icon: "headset-outline", label: "Support", onPress: () => setCompose("support") },
  ];

  return (
    <View>
      <AppText size={12} color={sub} style={{ marginBottom: 8 }}>
        This ride has ended — chat and calls are closed. Need help? Use the options below.
      </AppText>
      <View style={styles.row}>
        {actions.map((a) => (
          <Pressable
            key={a.key}
            onPress={a.onPress}
            style={({ pressed }) => [styles.btn, { backgroundColor: bg, borderColor: border, opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <Ionicons name={a.icon} size={18} color={a.key === "rate" && rated ? "#F5B301" : a.key === "report" && !onDark ? theme.danger : fg} />
            <AppText size={12} weight="semibold" color={fg} numberOfLines={1} style={{ marginTop: 4 }}>
              {a.label}
            </AppText>
            {!!a.hint && (
              <AppText size={10} color={sub}>
                {a.hint}
              </AppText>
            )}
          </Pressable>
        ))}
      </View>

      <SupportComposeSheet
        visible={!!compose}
        category={compose ?? "support"}
        rideId={rideId}
        trackingCode={trackingCode}
        onClose={() => setCompose(null)}
        onCreated={(t) => router.push({ pathname: "/(sidebar)/support_ticket", params: { id: t._id } })}
      />
      <RateReviewSheet visible={rateOpen} onClose={() => setRateOpen(false)} rideId={rideId} peerName={peerName} onChange={setReview} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  btn: {
    flex: 1,
    minHeight: 64,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    paddingVertical: 10,
  },
});
