/**
 * Rate & review a finished ride — exactly once. If a review already exists it
 * is shown read-only ("locked"); the server enforces the same rule.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppBottomModal } from "@/components/modals/AppBottomModal";
import { AppText } from "@/components/texts/AppText";
import { Field, PillButton } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { apiCode, apiMessage, reviewApi, type ReviewState } from "@/services/api/support.api";

const LABELS = ["", "Poor", "Fair", "Good", "Great", "Excellent"];

export function Stars({ value, onChange, size = 34 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          disabled={!onChange}
          onPress={() => onChange?.(n)}
          hitSlop={4}
          accessibilityRole={onChange ? "button" : undefined}
          accessibilityLabel={`${n} star${n > 1 ? "s" : ""}`}
        >
          <Ionicons name={n <= value ? "star" : "star-outline"} size={size} color={n <= value ? "#F5B301" : theme.muted} />
        </Pressable>
      ))}
    </View>
  );
}

export function RateReviewSheet({
  visible,
  onClose,
  rideId,
  peerName,
  onChange,
}: {
  visible: boolean;
  onClose: () => void;
  rideId: string;
  peerName?: string;
  onChange?: (s: ReviewState) => void;
}) {
  const { theme } = useTheme();
  const [state, setState] = useState<ReviewState | null>(null);
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !rideId) return;
    setError(null);
    reviewApi
      .get(rideId)
      .then((s) => {
        setState(s);
        onChange?.(s);
      })
      .catch((e) => setError(apiMessage(e, "Couldn't load this ride's rating.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, rideId]);

  const submit = async () => {
    if (!rating) {
      setError("Tap the stars to choose a rating.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const s = await reviewApi.submit(rideId, rating, review.trim());
      setState(s);
      onChange?.(s);
    } catch (e: any) {
      if (apiCode(e) === "ALREADY_REVIEWED" && e?.response?.data?.mine) {
        const s: ReviewState = { mine: e.response.data.mine, canReview: false, reason: "ALREADY_REVIEWED" };
        setState(s);
        onChange?.(s);
      } else setError(apiMessage(e, "Couldn't save your rating. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const mine = state?.mine;
  return (
    <AppBottomModal visible={visible} onClose={onClose}>
      <AppText size={20} weight="bold" color={theme.text}>
        {mine ? "Your rating" : `Rate ${peerName || "this ride"}`}
      </AppText>
      {!state && !error ? (
        <ActivityIndicator color={theme.primary} style={{ marginVertical: 30 }} />
      ) : mine ? (
        <View style={{ marginTop: 14 }}>
          <Stars value={mine.rating} />
          {!!mine.review && (
            <AppText size={15} color={theme.text} style={{ marginTop: 12 }}>
              “{mine.review}”
            </AppText>
          )}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14, marginBottom: 6 }}>
            <Ionicons name="lock-closed" size={13} color={theme.muted} />
            <AppText size={12} color={theme.muted}>
              Submitted — each ride can be rated once.
            </AppText>
          </View>
          <PillButton title="Done" variant="inverse" onPress={onClose} style={{ marginTop: 10 }} />
        </View>
      ) : state && !state.canReview ? (
        <AppText size={14} color={theme.muted} style={{ marginVertical: 16 }}>
          {state.reason === "RIDE_CANCELLED" ? "Cancelled rides can't be rated." : "You can rate this ride once it has been delivered."}
        </AppText>
      ) : (
        <View style={{ marginTop: 14 }}>
          <Stars value={rating} onChange={setRating} />
          <AppText size={13} color={theme.muted} style={{ marginTop: 6, marginBottom: 14, minHeight: 18 }}>
            {LABELS[rating]}
          </AppText>
          <Field
            value={review}
            onChangeText={setReview}
            placeholder="Write a review (optional)"
            multiline
            maxLength={500}
            style={{ minHeight: 80, textAlignVertical: "top" }}
            error={error}
          />
          <PillButton title="Submit rating" onPress={submit} loading={busy} disabled={!rating} />
          <AppText size={11} color={theme.muted} style={{ marginTop: 10, textAlign: "center" }}>
            You can only rate each ride once.
          </AppText>
        </View>
      )}
      {!!error && !state && (
        <AppText size={13} color={theme.primary} style={{ marginTop: 10 }}>
          {error}
        </AppText>
      )}
    </AppBottomModal>
  );
}
