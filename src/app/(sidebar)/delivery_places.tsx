/**
 * Delivery Locations — places from the customer's past deliveries.
 *   Filter: All / Pickups / Drop-offs · search · sort (Most frequent, Most
 *   recent, A–Z) · pin to top, rename, remove.
 *   Tap a place → "Use as pickup" / "Use as drop-off" opens a new booking with
 *   it filled in (a drop-off also brings the last receiver's name and phone).
 */
import React, { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import { AppText } from "@/components/texts/AppText";
import { AppBottomModal } from "@/components/modals/AppBottomModal";
import { showAlert } from "@/components/modals/AppAlert";
import { Chip, Field, PillButton, ScreenHeader, Segmented } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/contexts/ToastContext";
import { BaseUrl } from "@/config/env";
import { placesApi, placeSubtitle, placeTitle, type SavedPlace } from "@/services/api/places.api";
import { patchSavedPlace, useSavedPlaces } from "@/services/places/useSavedPlaces";

type Filter = "all" | "pickup" | "dropoff";
type Sort = "frequent" | "recent" | "az";

const SORTS: { key: Sort; label: string }[] = [
  { key: "frequent", label: "Most frequent" },
  { key: "recent", label: "Most recent" },
  { key: "az", label: "A–Z" },
];

const shortDate = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

const countFor = (p: SavedPlace, f: Filter) => (f === "pickup" ? p.pickupCount : f === "dropoff" ? p.dropoffCount : p.deliveryCount);
const lastFor = (p: SavedPlace, f: Filter) => (f === "pickup" ? p.lastPickupAt : f === "dropoff" ? p.lastDropoffAt : p.lastUsedAt);

export default function DeliveryPlacesScreen() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { places, loading, error, reload } = useSavedPlaces({ maxAgeMs: 0 });
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("frequent");
  const [q, setQ] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [active, setActive] = useState<SavedPlace | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (places || [])
      .filter((p) => (filter === "pickup" ? p.pickupCount > 0 : filter === "dropoff" ? p.dropoffCount > 0 : true))
      .filter((p) => !term || `${p.label || ""} ${p.address} ${p.receiver?.name || ""}`.toLowerCase().includes(term))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (sort === "az") return placeTitle(a).localeCompare(placeTitle(b));
        if (sort === "recent") return new Date(lastFor(b, filter) || 0).getTime() - new Date(lastFor(a, filter) || 0).getTime();
        return countFor(b, filter) - countFor(a, filter) || new Date(lastFor(b, filter) || 0).getTime() - new Date(lastFor(a, filter) || 0).getTime();
      });
  }, [places, filter, sort, q]);

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const close = () => {
    setActive(null);
    setRenaming(false);
  };

  /** Opens a new booking with this place filled in (if dispatch is open). */
  const startBookingWith = async (p: SavedPlace, role: "pickup" | "dropoff") => {
    close();
    try {
      const res = await axios.get(`${BaseUrl}/api/v1/notification/what-is-the-status`, { timeout: 8000 });
      if (res?.data?.active === false) {
        toast.addToast("No riders at the moment. Please try again a little later.", "error", "Dispatch unavailable");
        return;
      }
    } catch {
      /* can't check — the booking screen / server will say if dispatch is closed */
    }
    router.push({
      pathname: "/delivery_locations",
      params: {
        prefill: JSON.stringify({
          role,
          address: p.address,
          latitude: p.latitude,
          longitude: p.longitude,
          ...(role === "dropoff" && p.receiver ? { receiverName: p.receiver.name || "", receiverPhone: p.receiver.phone || "" } : {}),
        }),
      },
    });
  };

  const togglePin = async (p: SavedPlace) => {
    setBusy(true);
    try {
      const next = await placesApi.update(p.key, { pinned: !p.pinned });
      patchSavedPlace(p.key, next);
      toast.addToast(next?.pinned ? "Pinned to the top of your places." : "Unpinned.", "success", next?.pinned ? "Pinned" : "Unpinned");
      close();
    } catch (e: any) {
      toast.addToast(e?.response?.data?.message || "Please try again.", "error", "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  const saveLabel = async (p: SavedPlace) => {
    setBusy(true);
    try {
      const next = await placesApi.update(p.key, { label: newLabel.trim() || null });
      patchSavedPlace(p.key, next);
      toast.addToast(newLabel.trim() ? `Saved as “${newLabel.trim()}”.` : "Name removed.", "success", "Renamed");
      close();
    } catch (e: any) {
      toast.addToast(e?.response?.data?.message || "Please try again.", "error", "Couldn't rename");
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = (p: SavedPlace) => {
    close();
    // Let the sheet close first (iOS shows one modal at a time).
    setTimeout(
      () =>
        showAlert("Remove this place?", `${placeTitle(p)} will disappear from your list until you use it in a new delivery.`, [
          { text: "Keep", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: async () => {
              try {
                await placesApi.remove(p.key);
                patchSavedPlace(p.key, null);
                toast.addToast("Place removed from your list.", "success", "Removed");
              } catch (e: any) {
                toast.addToast(e?.response?.data?.message || "Please try again.", "error", "Couldn't remove");
              }
            },
          },
        ]),
      400,
    );
  };

  const card = { backgroundColor: theme.surface, borderColor: theme.border };
  const pill = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)";

  const renderItem = ({ item: p }: { item: SavedPlace }) => (
    <Pressable
      onPress={() => {
        setActive(p);
        setNewLabel(p.label || "");
        setRenaming(false);
      }}
      style={({ pressed }) => [{ borderRadius: 18, borderWidth: 1, padding: 14, marginBottom: 10, opacity: pressed ? 0.85 : 1 }, card]}
      accessibilityRole="button"
      accessibilityLabel={`${placeTitle(p)}, used ${p.deliveryCount} times`}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: p.pinned ? "rgba(245,166,35,0.16)" : pill, marginRight: 12 }}>
          <Ionicons
            name={p.pinned ? "star" : p.pickupCount >= p.dropoffCount ? "storefront-outline" : "location-outline"}
            size={18}
            color={p.pinned ? "#F5A623" : theme.text}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AppText size={15} weight="semibold" color={theme.text} numberOfLines={1}>
            {placeTitle(p)}
          </AppText>
          {!!placeSubtitle(p) && (
            <AppText size={12.5} color={theme.muted} numberOfLines={2} style={{ marginTop: 2 }}>
              {placeSubtitle(p)}
            </AppText>
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {p.pickupCount > 0 && <Tag icon="arrow-up-circle-outline" text={`Pickup ×${p.pickupCount}`} />}
            {p.dropoffCount > 0 && <Tag icon="arrow-down-circle-outline" text={`Drop-off ×${p.dropoffCount}`} />}
          </View>
          <AppText size={11.5} color={theme.muted} style={{ marginTop: 8 }}>
            {p.deliveryCount} deliver{p.deliveryCount === 1 ? "y" : "ies"} · Last used {shortDate(p.lastUsedAt).toLowerCase() === "today" ? "today" : shortDate(p.lastUsedAt)}
            {p.receiver?.name ? ` · ${p.receiver.name}` : ""}
          </AppText>
        </View>
        <Ionicons name="ellipsis-horizontal" size={18} color={theme.muted} />
      </View>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader title="Delivery Locations" />
      <FlatList
        data={list}
        keyExtractor={(p) => p.key}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 6 }}>
            <View style={{ marginHorizontal: -12 }}>
              <Segmented
                options={[
                  { key: "all", label: "All" },
                  { key: "pickup", label: "Pickups" },
                  { key: "dropoff", label: "Drop-offs" },
                ]}
                value={filter}
                onChange={setFilter}
              />
            </View>
            <View style={{ marginTop: 12 }}>
              <Field
                value={q}
                onChangeText={setQ}
                placeholder="Search address, name or receiver"
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="while-editing"
                accessibilityLabel="Search delivery locations"
              />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -4, marginBottom: 12 }}>
              {SORTS.map((s) => (
                <Chip key={s.key} label={s.label} on={sort === s.key} onPress={() => setSort(s.key)} />
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
          ) : error ? (
            <View style={{ alignItems: "center", marginTop: 40 }}>
              <AppText size={14} color={theme.text} style={{ textAlign: "center" }}>
                {error}
              </AppText>
              <PillButton title="Try again" variant="ghost" onPress={reload} style={{ marginTop: 12 }} />
            </View>
          ) : (
            <View style={{ alignItems: "center", marginTop: 40, paddingHorizontal: 24 }}>
              <Ionicons name="map-outline" size={34} color={theme.muted} />
              <AppText size={16} weight="semibold" color={theme.text} style={{ marginTop: 10, textAlign: "center" }}>
                {q || filter !== "all" ? "No matching places" : "No places yet"}
              </AppText>
              <AppText size={13} color={theme.muted} style={{ marginTop: 4, textAlign: "center" }}>
                {q || filter !== "all"
                  ? "Try a different search or filter."
                  : "Pickup and drop-off addresses from your deliveries will show up here, ready to reuse."}
              </AppText>
              {!q && filter === "all" && <PillButton title="Book a delivery" onPress={() => router.push("/delivery_locations")} style={{ marginTop: 16 }} />}
            </View>
          )
        }
      />

      {/* place actions */}
      <AppBottomModal visible={!!active} onClose={close}>
        {active && (
          <View>
            <AppText size={19} weight="bold" color={theme.text} numberOfLines={2}>
              {placeTitle(active)}
            </AppText>
            <AppText size={13} color={theme.muted} style={{ marginTop: 4 }}>
              {active.address}
            </AppText>
            <AppText size={12} color={theme.muted} style={{ marginTop: 6 }}>
              {active.pickupCount} pickup{active.pickupCount === 1 ? "" : "s"} · {active.dropoffCount} drop-off{active.dropoffCount === 1 ? "" : "s"} · last used {shortDate(active.lastUsedAt).toLowerCase()}
            </AppText>

            {renaming ? (
              <View style={{ marginTop: 16 }}>
                <Field
                  label="Name this place"
                  value={newLabel}
                  onChangeText={setNewLabel}
                  placeholder="e.g. My shop, Mum's house"
                  maxLength={40}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={() => saveLabel(active)}
                />
                <PillButton title={busy ? "Saving…" : "Save name"} onPress={() => saveLabel(active)} loading={busy} />
                <PillButton title="Cancel" variant="ghost" onPress={() => setRenaming(false)} style={{ marginTop: 8 }} />
              </View>
            ) : (
              <View style={{ marginTop: 16, gap: 8 }}>
                <Action icon="arrow-up-circle-outline" label="Use as pickup" sub="Start a new delivery from here" onPress={() => startBookingWith(active, "pickup")} />
                <Action
                  icon="arrow-down-circle-outline"
                  label="Use as drop-off"
                  sub={active.receiver?.name ? `Receiver: ${active.receiver.name}${active.receiver.phone ? ` · ${active.receiver.phone}` : ""}` : "Deliver here in a new booking"}
                  onPress={() => startBookingWith(active, "dropoff")}
                />
                <Action icon={active.pinned ? "star" : "star-outline"} label={active.pinned ? "Unpin" : "Pin to top"} onPress={() => togglePin(active)} disabled={busy} />
                <Action icon="create-outline" label={active.label ? "Rename" : "Give it a name"} onPress={() => setRenaming(true)} />
                <Action icon="trash-outline" label="Remove from list" danger onPress={() => confirmRemove(active)} />
              </View>
            )}
          </View>
        )}
      </AppBottomModal>
    </View>
  );
}

function Tag({ icon, text }: { icon: any; text: string }) {
  const { theme, isDark } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)" }}>
      <Ionicons name={icon} size={12} color={theme.textSecondary} />
      <AppText size={11.5} weight="medium" color={theme.textSecondary}>
        {text}
      </AppText>
    </View>
  );
}

function Action({ icon, label, sub, onPress, danger, disabled }: { icon: any; label: string; sub?: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  const { theme } = useTheme();
  const color = danger ? theme.primary : theme.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.surfaceAlt : theme.surface, opacity: disabled ? 0.5 : 1 })}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={color} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <AppText size={14.5} weight="semibold" color={color}>
          {label}
        </AppText>
        {!!sub && (
          <AppText size={12} color={theme.muted} numberOfLines={1} style={{ marginTop: 1 }}>
            {sub}
          </AppText>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.muted} />
    </Pressable>
  );
}
