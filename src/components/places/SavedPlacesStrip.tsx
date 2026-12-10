/**
 * Saved / frequent places inside the booking location pickers. Tap a chip to
 * fill the address at once (drop-offs also pre-fill the last receiver).
 * Hidden when the customer has no past places.
 */
import React from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import { placeTitle, type SavedPlace } from "@/services/api/places.api";
import { placesFor, useSavedPlaces } from "@/services/places/useSavedPlaces";

type Props = {
  role: "pickup" | "dropoff";
  onSelect: (place: SavedPlace) => void;
  /** Hide the chip that is already selected. */
  selectedAddress?: string;
};

export function SavedPlacesStrip({ role, onSelect, selectedAddress }: Props) {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const { places } = useSavedPlaces();
  const list = placesFor(places, role).filter((p) => p.address !== selectedAddress);
  if (!list.length) return null;

  const chipBg = isDark ? "rgba(255,255,255,0.06)" : "#FFFFFF";
  const chipBorder = isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)";

  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
        <Ionicons name="bookmark-outline" size={13} color={theme.muted} />
        <AppText size={11.5} weight="semibold" color={theme.muted} style={{ marginLeft: 5, flex: 1, letterSpacing: 0.4 }}>
          {role === "pickup" ? "YOUR PICKUP PLACES" : "YOUR DROP-OFF PLACES"}
        </AppText>
        <Pressable onPress={() => router.push("/delivery_places")} hitSlop={8} accessibilityRole="link" accessibilityLabel="See all delivery locations">
          <AppText size={12} weight="semibold" color={theme.primary}>
            See all
          </AppText>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
        {list.map((p) => {
          const uses = role === "pickup" ? p.pickupCount : p.dropoffCount;
          return (
            <Pressable
              key={p.key}
              onPress={() => onSelect(p)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                maxWidth: 230,
                paddingVertical: 9,
                paddingHorizontal: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: chipBorder,
                backgroundColor: chipBg,
                opacity: pressed ? 0.7 : 1,
              })}
              accessibilityRole="button"
              accessibilityLabel={`Use ${placeTitle(p)} as ${role === "pickup" ? "pickup" : "drop-off"}`}
            >
              <Ionicons
                name={p.pinned ? "star" : role === "pickup" ? "storefront-outline" : "location-outline"}
                size={15}
                color={p.pinned ? "#F5A623" : theme.text}
              />
              <View style={{ flexShrink: 1 }}>
                <AppText size={13} weight="semibold" color={theme.text} numberOfLines={1}>
                  {placeTitle(p)}
                </AppText>
                <AppText size={11} color={theme.muted} numberOfLines={1}>
                  {uses > 0 ? `Used ${uses}×` : `Used ${p.deliveryCount}× before`}
                  {role === "dropoff" && p.receiver?.name ? ` · ${p.receiver.name}` : ""}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
