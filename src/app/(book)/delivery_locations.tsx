import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { useState, useRef, useEffect, Fragment } from "react";
import {
  StyleSheet,
  View,
  Pressable,
  ScrollView,
  Platform,
  StatusBar,
  KeyboardAvoidingView,
  Animated,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SavedPlacesStrip } from "@/components/places/SavedPlacesStrip";
import type { SavedPlace } from "@/services/api/places.api";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAppDispatch } from "@/store/hooks";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/contexts/ToastContext";
import { AppText } from "@/components/texts/AppText";
import { AppTextInput } from "@/components/inputs/AppTextInput";
import { GooglePlacesAutocomplete } from "@/components/inputs/GooglePlacesAutocomplete";
import { calculateTotalDistancePrice } from "@/store/slices/rides";
import { loadDraft, rememberDraft, startDraftId } from "@/services/liveActivity";

type DeliveryDestination = {
  id: string;
  address: string;
  latitude: number;
  longitude: number;
  receiverName: string;
  phoneNumber: string;
  selectedPackages: string[];
  otherPackage?: string;
  phoneError?: string;
  addressError?: string;
  nameError?: string;
};

type PickupLocation = {
  address: string;
  latitude: number;
  longitude: number;
};

/**
 * Two ways to send:
 *   multi_dropoff  1 pickup → up to 10 drop-offs (the original flow)
 *   multi_pickup   up to 10 pickups → 1 drop-off (collect from several shops)
 * The server prices every leg (≥ ₦3,000 each) and adds them up.
 */
type DeliveryMode = "multi_dropoff" | "multi_pickup";

type PickupStop = {
  id: string;
  address: string;
  latitude: number;
  longitude: number;
  senderName: string;
  senderPhone: string;
  notes: string;
  selectedPackages: string[];
  otherPackage?: string;
  phoneError?: string;
  addressError?: string;
};

const MAX_PICKUPS = 10;
const newPickupStop = (id: string): PickupStop => ({
  id,
  address: "",
  latitude: 0,
  longitude: 0,
  senderName: "",
  senderPhone: "",
  notes: "",
  selectedPackages: ["Documents"],
  otherPackage: "",
});

const ACCENT = "#FF0000";
const ACCENT_DIM = "rgba(255,0,0,0.08)";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const RADIUS = { sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

const PORT_HARCOURT_COORDS = "4.8156,7.0498";
const PORT_HARCOURT_RADIUS = "25000";

const PACKAGE_OPTIONS = [
  "Documents",
  "Food & Meals",
  "Clothing / Apparel",
  "Electronics",
  "Groceries",
  "Fragile / Box",
  "Others",
];

// The autocomplete is a JS component without prop types.
const PlacesInput: any = GooglePlacesAutocomplete;

// --- SHIMMER EFFECT COMPONENT ---
function ShimmerPlaceholder({
  width,
  height,
  style,
}: {
  width: any;
  height: number;
  style?: any;
}) {
  const { isDark, theme } = useTheme();
  const animatedValue = useRef(new Animated.Value(0)).current;
  const numericWidth = typeof width === "number" ? width : 300;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(animatedValue, {
        toValue: 1,
        duration: 1200,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [animatedValue]);

  const translateX = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-numericWidth, numericWidth],
  });

  return (
    <View
      style={[
        {
          width,
          height,
          backgroundColor: theme.surface,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View style={{ flex: 1, transform: [{ translateX }] }}>
        <LinearGradient
          colors={
            isDark
              ? ["#121212", "#262626", "#121212"]
              : ["#F4F4F4", "#FFFFFF", "#F4F4F4"]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

// --- FULL SCREEN SHIMMER LOADER ---
function ShimmerLoader() {
  const { isDark, theme } = useTheme();
  const cardBg = isDark ? theme.surface : theme.background;

  return (
    <ScrollView style={styles.scrollBody}>
      {/* Pickup Card Shimmer */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: cardBg, marginBottom: 20 },
        ]}
      >
        <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
          <ShimmerPlaceholder
            width={30}
            height={30}
            style={{ borderRadius: 15 }}
          />
          <ShimmerPlaceholder
            width={150}
            height={20}
            style={{ borderRadius: 4 }}
          />
        </View>
        <ShimmerPlaceholder
          width="100%"
          height={52}
          style={{ borderRadius: 16 }}
        />
      </View>

      {/* Destination Card Shimmer */}
      <View style={[styles.destinationCard, { backgroundColor: cardBg }]}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <ShimmerPlaceholder
            width={120}
            height={24}
            style={{ borderRadius: 12 }}
          />
          <ShimmerPlaceholder
            width={24}
            height={24}
            style={{ borderRadius: 12 }}
          />
        </View>
        <ShimmerPlaceholder
          width={100}
          height={16}
          style={{ marginBottom: 10, borderRadius: 4 }}
        />
        <ShimmerPlaceholder
          width="100%"
          height={52}
          style={{ borderRadius: 16, marginBottom: 20 }}
        />
        <ShimmerPlaceholder
          width={110}
          height={16}
          style={{ marginBottom: 8, borderRadius: 4 }}
        />
        <ShimmerPlaceholder
          width="100%"
          height={50}
          style={{ borderRadius: 16, marginBottom: 12 }}
        />
        <ShimmerPlaceholder
          width={140}
          height={16}
          style={{ marginBottom: 8, borderRadius: 4 }}
        />
        <ShimmerPlaceholder
          width="100%"
          height={50}
          style={{ borderRadius: 16 }}
        />
      </View>
    </ScrollView>
  );
}

export default function DeliveryLocationsScreen() {
  const { isDark, theme } = useTheme();
  const router = useRouter();
  const { addToast } = useToast();
  const dispatch = useAppDispatch();

  const accent = (theme as any).primary ?? ACCENT;
  const accentDim = (theme as any).primarySoft ?? ACCENT_DIM;
  const mutedText =
    (theme as any).textSecondary ??
    (theme as any).muted ??
    (isDark ? "#8E8E93" : "#666666");
  const cardBg = isDark ? theme.surface : theme.background;
  const inputBg = isDark ? theme.background : theme.surface;

  const pickupRef = useRef<any>(null);
  const destinationRefs = useRef<Record<string, any>>({});

  const [pickup, setPickup] = useState<PickupLocation>({
    address: "",
    latitude: 0,
    longitude: 0,
  });

  const [destinations, setDestinations] = useState<DeliveryDestination[]>([
    {
      id: "dest_1",
      address: "",
      latitude: 0,
      longitude: 0,
      receiverName: "",
      phoneNumber: "",
      selectedPackages: ["Documents"],
      otherPackage: "",
    },
  ]);

  const [showDestinations, setShowDestinations] = useState(false);

  // ---- Delivery mode: 1 pickup → many drop-offs, or many pickups → 1 drop-off ----
  const [mode, setMode] = useState<DeliveryMode>("multi_dropoff");
  const [pickupStops, setPickupStops] = useState<PickupStop[]>([
    newPickupStop("pick_1"),
    newPickupStop("pick_2"),
  ]);
  const pickupStopRefs = useRef<Record<string, any>>({});
  const isMultiPickup = mode === "multi_pickup";
  const firstStopReady =
    !!pickupStops[0]?.address && pickupStops[0]?.latitude !== 0;

  const switchMode = (next: DeliveryMode) => {
    if (next === mode) return;
    if (next === "multi_pickup") {
      if (pickup.address && pickup.latitude !== 0) {
        setPickupStops((prev) => [
          {
            ...prev[0],
            address: pickup.address,
            latitude: pickup.latitude,
            longitude: pickup.longitude,
            addressError: undefined,
          },
          ...(prev.length > 1
            ? prev.slice(1)
            : [newPickupStop(`pick_${Date.now()}`)]),
        ]);
      }
      if (destinations.length > 1) {
        setDestinations((prev) => [prev[0]]);
        addToast(
          "Several pickups go to one drop-off, so only your first drop-off was kept.",
          "success",
        );
      }
    } else {
      const first = pickupStops[0];
      if (first?.address && first.latitude !== 0) {
        setPickup({
          address: first.address,
          latitude: first.latitude,
          longitude: first.longitude,
        });
      }
    }
    setMode(next);
  };

  const updatePickupStop = (id: string, updates: Partial<PickupStop>) => {
    setPickupStops((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...updates };
        if ("senderPhone" in updates) {
          const num = updates.senderPhone || "";
          next.phoneError =
            num.length > 0 && !/^0\d{10}$/.test(num)
              ? "Must be 11 digits starting with 0"
              : undefined;
        }
        return next;
      }),
    );
  };

  const clearPickupStop = (id: string) => {
    setPickupStops((prev) =>
      prev.map((item) => (item.id === id ? newPickupStop(id) : item)),
    );
    pickupStopRefs.current[id]?.clear?.();
  };

  const addPickupStop = () => {
    if (pickupStops.length >= MAX_PICKUPS) {
      addToast(`You can add up to ${MAX_PICKUPS} pickups.`, "error");
      return;
    }
    setPickupStops((prev) => [...prev, newPickupStop(`pick_${Date.now()}`)]);
  };

  const removePickupStop = (id: string) => {
    if (pickupStops.length <= 2) return;
    setPickupStops((prev) => prev.filter((p) => p.id !== id));
    delete pickupStopRefs.current[id];
  };

  const togglePickupPackage = (id: string, option: string) => {
    setPickupStops((prev) =>
      prev.map((stop) => {
        if (stop.id !== id) return stop;
        let sel = [...(stop.selectedPackages || [])];
        if (option === "Others") {
          sel = sel.includes("Others")
            ? sel.filter((p) => p !== "Others")
            : [...sel, "Others"];
        } else {
          sel = sel.includes(option)
            ? sel.filter((p) => p !== option)
            : [...sel.filter((p) => p !== "Others"), option];
        }
        return { ...stop, selectedPackages: sel };
      }),
    );
  };

  const pickSavedPickupStop = (id: string, p: SavedPlace) => {
    setPickupStops((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const phone = item.senderPhone || p.sender?.phone || "";
        return {
          ...item,
          address: p.address,
          latitude: p.latitude,
          longitude: p.longitude,
          senderName: item.senderName || p.sender?.name || "",
          senderPhone: phone,
          phoneError:
            phone.length > 0 && !/^0\d{10}$/.test(phone)
              ? "Must be 11 digits starting with 0"
              : undefined,
          addressError: undefined,
        };
      }),
    );
    pickupStopRefs.current[id]?.setAddressText?.(p.address);
  };

  // ---- Saved places (Delivery Locations page → "Use as pickup / drop-off") ----
  const params = useLocalSearchParams<{ prefill?: string; resumeDraft?: string }>();
  const prefillDone = useRef(false);
  useEffect(() => {
    if (prefillDone.current || !params.prefill) return;
    prefillDone.current = true;
    try {
      const p = JSON.parse(String(params.prefill));
      const lat = Number(p?.latitude);
      const lng = Number(p?.longitude);
      if (
        typeof p?.address !== "string" ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      )
        return;
      if (p.role === "pickup") {
        setPickup({ address: p.address, latitude: lat, longitude: lng });
        setTimeout(() => pickupRef.current?.setAddressText?.(p.address), 50);
      } else {
        setDestinations((prev) =>
          prev.map((d, i) =>
            i === 0
              ? {
                  ...d,
                  address: p.address,
                  latitude: lat,
                  longitude: lng,
                  receiverName:
                    typeof p.receiverName === "string"
                      ? p.receiverName
                      : d.receiverName,
                  phoneNumber:
                    typeof p.receiverPhone === "string"
                      ? p.receiverPhone
                      : d.phoneNumber,
                  addressError: undefined,
                }
              : d,
          ),
        );
        addToast(
          "Drop-off added. Now choose where to pick up from.",
          "success",
        );
      }
    } catch {
      /* ignore a malformed link */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.prefill]);

  const pickSavedPickup = (p: SavedPlace) => {
    setPickup({
      address: p.address,
      latitude: p.latitude,
      longitude: p.longitude,
    });
    pickupRef.current?.setAddressText?.(p.address);
  };

  const [isLoadingCalculatePrice, setIsLoadingCalculatePrice] = useState(false);

  useEffect(() => {
    if (pickup.address && pickup.latitude !== 0) {
      setShowDestinations(true);
    }
  }, [pickup.address, pickup.latitude]);

  // ---- iOS Live Activity: unfinished "Send a package" ------------------
  // Every edit is remembered (addresses WITH coordinates, so the card's deep
  // link can truly resume). Nothing appears while the app is open: the
  // reminder card is raised by LiveActivityBridge only if the app is
  // backgrounded with this draft unfinished.
  const draftIdRef = useRef<string | null>(null);
  useEffect(() => {
    loadDraft().then((stored) => {
      draftIdRef.current = stored?.draftId ?? startDraftId();
    });
  }, []);

  useEffect(() => {
    if (!draftIdRef.current) return;
    const activePickup = isMultiPickup ? pickupStops[0] : pickup;
    const firstDrop = destinations[0];
    if (!activePickup?.address && !firstDrop?.address) return;
    rememberDraft({
      draftId: draftIdRef.current,
      step: "addresses",
      pickupAddress: activePickup?.address || null,
      dropoffAddress: firstDrop?.address || null,
      stopCount: isMultiPickup ? pickupStops.length : destinations.length,
      deliveryMode: mode,
      priceLabel: null,
      form: { mode, pickup, pickupStops, destinations },
    }).catch(() => undefined);
  }, [pickup, pickupStops, destinations, mode, isMultiPickup]);

  // Opened from the reminder card (pickars://…?resumeDraft=1): put the form
  // back exactly as it was left, coordinates included.
  const resumeDone = useRef(false);
  useEffect(() => {
    if (resumeDone.current || params.resumeDraft !== "1") return;
    resumeDone.current = true;
    loadDraft().then((stored) => {
      const form = stored?.form as
        | { mode?: DeliveryMode; pickup?: PickupLocation; pickupStops?: PickupStop[]; destinations?: DeliveryDestination[] }
        | undefined;
      if (!form) return;
      draftIdRef.current = stored!.draftId;
      if (form.mode) setMode(form.mode);
      if (form.pickup?.address) {
        setPickup(form.pickup);
        setTimeout(() => pickupRef.current?.setAddressText?.(form.pickup!.address), 50);
      }
      if (Array.isArray(form.pickupStops) && form.pickupStops.length) {
        setPickupStops(form.pickupStops);
        setTimeout(() => {
          form.pickupStops!.forEach((s) => pickupStopRefs.current[s.id]?.setAddressText?.(s.address));
        }, 50);
      }
      if (Array.isArray(form.destinations) && form.destinations.length) {
        setDestinations(form.destinations);
        setTimeout(() => {
          form.destinations!.forEach((d) => destinationRefs.current[d.id]?.setAddressText?.(d.address));
        }, 50);
      }
      addToast("Picking up where you left off.", "success");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.resumeDraft]);

  const updatePickup = (updates: Partial<PickupLocation>) => {
    setPickup((prev) => ({ ...prev, ...updates }));
  };

  const clearPickup = () => {
    setPickup({ address: "", latitude: 0, longitude: 0 });
    pickupRef.current?.clear?.();
    setShowDestinations(false);
  };

  const pickSavedDropoff = (id: string, p: SavedPlace) => {
    setDestinations((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const phone = item.phoneNumber || p.receiver?.phone || "";
        return {
          ...item,
          address: p.address,
          latitude: p.latitude,
          longitude: p.longitude,
          receiverName: item.receiverName || p.receiver?.name || "",
          phoneNumber: phone,
          phoneError:
            phone.length > 0 && !/^0\d{10}$/.test(phone)
              ? "Must be 11 digits starting with 0"
              : undefined,
          addressError: undefined,
        };
      }),
    );
    destinationRefs.current[id]?.setAddressText?.(p.address);
  };

  const updateDestination = (
    id: string,
    updates: Partial<DeliveryDestination>,
  ) => {
    setDestinations((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...updates };
        if ("phoneNumber" in updates) {
          const num = updates.phoneNumber || "";
          next.phoneError =
            num.length > 0 && !/^0\d{10}$/.test(num)
              ? "Must be 11 digits starting with 0"
              : undefined;
        }
        if ("receiverName" in updates) {
          next.nameError = undefined;
        }
        return next;
      }),
    );
  };

  const togglePackageSelection = (id: string, option: string) => {
    setDestinations((prev) =>
      prev.map((dest) => {
        if (dest.id !== id) return dest;
        let newSelected = [...(dest.selectedPackages || [])];

        if (option === "Others") {
          newSelected = newSelected.includes("Others")
            ? newSelected.filter((p) => p !== "Others")
            : [...newSelected, "Others"];
        } else {
          newSelected = newSelected.includes(option)
            ? newSelected.filter((p) => p !== option)
            : [...newSelected.filter((p) => p !== "Others"), option];
        }
        return { ...dest, selectedPackages: newSelected };
      }),
    );
  };

  const clearDestination = (id: string) => {
    setDestinations((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              address: "",
              latitude: 0,
              longitude: 0,
              receiverName: "",
              phoneNumber: "",
              selectedPackages: ["Documents"],
              otherPackage: "",
              phoneError: undefined,
              addressError: undefined,
              nameError: undefined,
            }
          : item,
      ),
    );
    destinationRefs.current[id]?.clear?.();
  };

  const addDeliveryStop = () => {
    const newId = `dest_${Date.now()}`;
    setDestinations((prev) => [
      ...prev,
      {
        id: newId,
        address: "",
        latitude: 0,
        longitude: 0,
        receiverName: "",
        phoneNumber: "",
        selectedPackages: ["Documents"],
        otherPackage: "",
      },
    ]);
  };

  const removeDeliveryStop = (id: string) => {
    if (destinations.length === 1) return;
    setDestinations((prev) => prev.filter((d) => d.id !== id));
    delete destinationRefs.current[id];
  };

  const handleProceed = async () => {
    if (isLoadingCalculatePrice) return;
    let hasError = false;

    if (isMultiPickup) {
      pickupStops.forEach((s, i) => {
        if (!s.address || s.latitude === 0) {
          updatePickupStop(s.id, {
            addressError: `Please select a valid address for pickup ${i + 1}`,
          });
          hasError = true;
        }
        if (s.senderPhone && !/^0\d{10}$/.test(s.senderPhone)) {
          updatePickupStop(s.id, {
            phoneError: "Invalid phone (11 digits, start with 0)",
          });
          hasError = true;
        }
        if ((s.selectedPackages || []).length === 0) {
          addToast(
            `Please choose what's being collected at pickup ${i + 1}`,
            "error",
          );
          hasError = true;
        }
      });
      if (pickupStops.length < 2) {
        addToast("Add at least two pickups, or switch to one pickup.", "error");
        hasError = true;
      }
    } else if (!pickup.address || pickup.latitude === 0) {
      addToast("Please select a valid pickup address", "error");
      hasError = true;
    }

    const stops = isMultiPickup ? destinations.slice(0, 1) : destinations;

    stops.forEach((d) => {
      if (!d.address || d.latitude === 0) {
        updateDestination(d.id, {
          addressError: "Please select a valid address",
        });
        hasError = true;
      }
      if (!/^0\d{10}$/.test(d.phoneNumber || "")) {
        updateDestination(d.id, {
          phoneError: "Invalid phone (11 digits, start with 0)",
        });
        hasError = true;
      }
      if (!d.receiverName || d.receiverName.trim().length === 0) {
        updateDestination(d.id, { nameError: "Receiver's name is required" });
        hasError = true;
      }
      if ((d.selectedPackages || []).length === 0) {
        addToast(
          "Please select at least one package type per destination",
          "error",
        );
        hasError = true;
      }
    });

    if (hasError) return;

    const transformedDeliveryLocations = stops.map((location) => ({
      deliveryLatitude: location.latitude,
      deliveryLongitude: location.longitude,
      deliveryAddress: location.address,
      receiverName: location.receiverName,
      receiverPhoneNumber: location.phoneNumber,
      items: location.selectedPackages.map((packageName) => ({
        itemName:
          packageName === "Others"
            ? location.otherPackage || "Others"
            : packageName,
      })),
    }));

    const transformedPickups = isMultiPickup
      ? pickupStops.map((s) => ({
          pickupLatitude: s.latitude,
          pickupLongitude: s.longitude,
          pickupAddress: s.address,
          senderName: s.senderName.trim() || undefined,
          senderPhoneNumber: s.senderPhone.trim() || undefined,
          notes: s.notes.trim() || undefined,
          items: s.selectedPackages.map((packageName) => ({
            itemName:
              packageName === "Others"
                ? s.otherPackage || "Others"
                : packageName,
          })),
        }))
      : null;

    const transformedPickupLocation = transformedPickups
      ? transformedPickups[0]
      : {
          pickupLatitude: pickup.latitude,
          pickupLongitude: pickup.longitude,
          pickupAddress: pickup.address,
        };

    const distanceDetails = transformedPickups
      ? {
          pickups: transformedPickups.map((s) => ({
            lat: s.pickupLatitude,
            lng: s.pickupLongitude,
          })),
          deliveryPoints: stops.map((loc) => ({
            lat: loc.latitude,
            lng: loc.longitude,
          })),
        }
      : {
          pickupLat: pickup.latitude,
          pickupLng: pickup.longitude,
          deliveryPoints: stops.map((loc) => ({
            lat: loc.latitude,
            lng: loc.longitude,
          })),
        };

    try {
      setIsLoadingCalculatePrice(true);

      const result = await dispatch(
        calculateTotalDistancePrice(distanceDetails),
      ).unwrap();

      addToast("Calculated total distance and price!", "success");

      router.push({
        pathname: "/(book)/choose_an_option",
        params: {
          pickupLocation: JSON.stringify(transformedPickupLocation),
          deliveryLocations: JSON.stringify(transformedDeliveryLocations),
          deliveryMode: mode,
          ...(transformedPickups
            ? { pickupLocations: JSON.stringify(transformedPickups) }
            : {}),
          choices: JSON.stringify(result.choices),
          rideHistory: JSON.stringify(result.rideHistory || null),
          isSurge: result?.isSurge === true ? "true" : "false",
        },
      });
    } catch (error: any) {
      console.log("Error calculating distance and price:", error);
      addToast(
        error?.message ||
          "An error occurred while calculating the delivery price.",
        "error",
      );
    } finally {
      setIsLoadingCalculatePrice(false);
    }
  };

  // High-contrast CTA tokens that invert cleanly between Light and Dark mode
  const ctaGradient: [string, string] = isDark
    ? ["#FFFFFF", "#F2F2F7"]
    : ["#111111", "#000000"];
  const ctaTextColor = isDark ? "#111111" : "#FFFFFF";
  const ctaArrowBg = isDark ? "#111111" : "#FFFFFF";
  const ctaArrowColor = isDark ? "#FFFFFF" : "#111111";

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: (theme as any).newBg ?? theme.background },
      ]}
    >
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* HEADER */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: theme.border,
            backgroundColor: theme.background,
          },
        ]}
      >
        <GlassBackButton style={styles.backButton} />

        <View style={styles.headerTitleWrap}>
          <AppText
            size={10}
            weight="bold"
            color={accent}
            style={[styles.monoText, { letterSpacing: 1.5 }]}
          >
            PICKARS
          </AppText>
          <AppText size={15} weight="bold" color={theme.text}>
            New Delivery
          </AppText>
        </View>

        <Pressable
          onPress={() => router.push("/delivery_places")}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Your delivery locations"
          style={{ width: 30, alignItems: "flex-end" }}
        >
          <Ionicons name="bookmarks-outline" size={20} color={theme.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        {isLoadingCalculatePrice ? (
          <ShimmerLoader />
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollBody}
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled
          >
            {/* MODE SWITCHER */}
            <View
              style={[
                styles.modeTrack,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
              accessibilityRole="tablist"
            >
              {(
                [
                  {
                    key: "multi_dropoff",
                    title: "1 Pickup",
                    sub: "→ Multiple drop-offs",
                    icon: "git-branch-outline",
                  },
                  {
                    key: "multi_pickup",
                    title: "Multiple Pickups",
                    sub: "→ 1 drop-off",
                    icon: "git-merge-outline",
                  },
                ] as const
              ).map((o) => {
                const on = mode === o.key;
                const activeBg = isDark ? "#FFFFFF" : "#111111";
                const activeColor = isDark ? "#000000" : "#FFFFFF";
                const activeSub = isDark
                  ? "rgba(0,0,0,0.75)"
                  : "rgba(255,255,255,0.75)";
                return (
                  <Pressable
                    key={o.key}
                    onPress={() => switchMode(o.key)}
                    style={[
                      styles.modeItem,
                      on && { backgroundColor: activeBg },
                    ]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${o.title} ${o.sub}`}
                  >
                    <Ionicons
                      name={o.icon}
                      size={16}
                      color={on ? activeColor : mutedText}
                    />
                    <View style={{ flexShrink: 1 }}>
                      <AppText
                        size={12.5}
                        weight="bold"
                        color={on ? activeColor : theme.text}
                        style={{ color: on ? activeColor : theme.text }}
                        numberOfLines={1}
                      >
                        {o.title}
                      </AppText>
                      <AppText
                        size={10.5}
                        color={on ? activeSub : mutedText}
                        style={{ color: on ? activeSub : mutedText }}
                        numberOfLines={1}
                      >
                        {o.sub}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {isMultiPickup ? (
              <>
                <View style={[styles.titleContainer, { marginTop: 6 }]}>
                  <AppText size={17} weight="bold" color={theme.text}>
                    Picking up from?
                  </AppText>
                  <AppText size={12} color={mutedText} style={{ marginTop: 2 }}>
                    The rider collects from each place in this order, then
                    delivers everything to one drop-off.
                  </AppText>
                </View>

                {pickupStops.map((stop, index) => (
                  <Fragment key={stop.id}>
                    {index > 0 && (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.stopConnector,
                          { borderLeftColor: accent },
                        ]}
                      />
                    )}
                    <PickupStopCard
                      stop={stop}
                      index={index}
                      theme={theme}
                      isDark={isDark}
                      accent={accent}
                      mutedText={mutedText}
                      cardBg={cardBg}
                      inputBg={inputBg}
                      showDelete={pickupStops.length > 2}
                      onDelete={removePickupStop}
                      onUpdate={updatePickupStop}
                      onClear={clearPickupStop}
                      togglePackage={togglePickupPackage}
                      onPickSaved={pickSavedPickupStop}
                      zIndex={2000 - index}
                      registerRef={(ref: any) => {
                        if (ref) pickupStopRefs.current[stop.id] = ref;
                      }}
                    />
                  </Fragment>
                ))}

                {pickupStops.length < MAX_PICKUPS && (
                  <Pressable
                    style={[styles.addStopButton, { borderColor: accent }]}
                    onPress={addPickupStop}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add-circle" size={22} color={accent} />
                    <AppText size={15} weight="bold" color={accent}>
                      Add Another Pickup
                    </AppText>
                  </Pressable>
                )}

                {firstStopReady && destinations[0] && (
                  <>
                    <View style={[styles.titleContainer, { marginTop: 26 }]}>
                      <AppText size={17} weight="bold" color={theme.text}>
                        Delivering to?
                      </AppText>
                    </View>
                    <DestinationCard
                      dest={destinations[0]}
                      index={0}
                      theme={theme}
                      isDark={isDark}
                      accent={accent}
                      accentDim={accentDim}
                      mutedText={mutedText}
                      cardBg={cardBg}
                      inputBg={inputBg}
                      showDelete={false}
                      onDelete={removeDeliveryStop}
                      onUpdate={updateDestination}
                      onClear={clearDestination}
                      togglePackage={togglePackageSelection}
                      zIndex={900}
                      registerRef={(ref: any) => {
                        if (ref)
                          destinationRefs.current[destinations[0].id] = ref;
                      }}
                      onPickSaved={pickSavedDropoff}
                    />
                  </>
                )}
              </>
            ) : (
              <>
                {/* PICKUP SECTION */}
                <View
                  style={[
                    styles.sectionCard,
                    {
                      backgroundColor: cardBg,
                      borderColor: theme.border,
                      zIndex: 2000,
                    },
                  ]}
                >
                  <View style={styles.sectionHeaderRow}>
                    <View
                      style={[
                        styles.sectionIconBubble,
                        { backgroundColor: inputBg },
                      ]}
                    >
                      <Ionicons
                        name="storefront"
                        size={15}
                        color={theme.text}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText
                        size={10}
                        weight="bold"
                        color={mutedText}
                        style={[styles.monoText, { letterSpacing: 1 }]}
                      >
                        START
                      </AppText>
                      <AppText size={17} weight="bold" color={theme.text}>
                        Picking from?
                      </AppText>
                    </View>
                  </View>

                  <View style={styles.autocompleteWrap}>
                    <PlacesInput
                      ref={pickupRef}
                      placeholder="Search your pickup location (shop, home, office...)"
                      onPress={(data: any, details: any) => {
                        const lat = details?.geometry?.location?.lat || 0;
                        const lng = details?.geometry?.location?.lng || 0;
                        updatePickup({
                          address: data.description,
                          latitude: lat,
                          longitude: lng,
                        });
                      }}
                      query={{
                        language: "en",
                        components: "country:ng",
                        location: PORT_HARCOURT_COORDS,
                        radius: PORT_HARCOURT_RADIUS,
                        strictbounds: true,
                      }}
                      fetchDetails={true}
                      debounce={350}
                      enablePoweredByContainer={false}
                      listViewDisplayed="auto"
                      keyboardShouldPersistTaps="always"
                      textInputProps={{
                        placeholderTextColor: mutedText,
                        defaultValue: pickup.address,
                      }}
                      styles={{
                        container: { flex: 0 },
                        textInput: {
                          fontFamily: "Lufga-Regular",
                          height: 52,
                          borderRadius: 16,
                          paddingHorizontal: 16,
                          backgroundColor: inputBg,
                          borderColor: theme.border,
                          color: theme.text,
                          borderWidth: 1,
                          marginTop: 0,
                          fontSize: 13,
                        },
                        listView: {
                          position: "absolute",
                          top: 56,
                          left: 0,
                          right: 0,
                          backgroundColor: theme.surface,
                          borderRadius: 16,
                          borderColor: theme.border,
                          borderWidth: 1,
                          zIndex: 3000,
                          elevation: 12,
                        },
                      }}
                    />
                  </View>

                  {!pickup.address && (
                    <SavedPlacesStrip
                      role="pickup"
                      onSelect={pickSavedPickup}
                    />
                  )}

                  {!!pickup.address && (
                    <Pressable onPress={clearPickup} style={styles.clearBtn}>
                      <Ionicons name="close-circle" size={14} color={accent} />
                      <AppText size={12} color={accent}>
                        Clear Pickup
                      </AppText>
                    </Pressable>
                  )}
                </View>

                {/* DESTINATIONS SECTION - Auto shown after pickup */}
                {showDestinations && (
                  <>
                    <View style={[styles.titleContainer, { marginTop: 26 }]}>
                      <AppText size={17} weight="bold" color={theme.text}>
                        Sending to?
                      </AppText>
                    </View>

                    {destinations.map((dest, index) => (
                      <Fragment key={dest.id}>
                        {index > 0 && (
                          <View
                            pointerEvents="none"
                            style={[
                              styles.stopConnector,
                              { borderLeftColor: accent },
                            ]}
                          />
                        )}
                        <DestinationCard
                          dest={dest}
                          index={index}
                          theme={theme}
                          isDark={isDark}
                          accent={accent}
                          accentDim={accentDim}
                          mutedText={mutedText}
                          cardBg={cardBg}
                          inputBg={inputBg}
                          showDelete={destinations.length > 1}
                          onDelete={removeDeliveryStop}
                          onUpdate={updateDestination}
                          onClear={clearDestination}
                          togglePackage={togglePackageSelection}
                          zIndex={1000 - index}
                          registerRef={(ref: any) => {
                            if (ref) destinationRefs.current[dest.id] = ref;
                          }}
                          onPickSaved={pickSavedDropoff}
                        />
                      </Fragment>
                    ))}

                    <Pressable
                      style={[styles.addStopButton, { borderColor: accent }]}
                      onPress={addDeliveryStop}
                    >
                      <Ionicons name="add-circle" size={22} color={accent} />
                      <AppText size={15} weight="bold" color={accent}>
                        Add Another Delivery Location
                      </AppText>
                    </Pressable>
                  </>
                )}
              </>
            )}
          </ScrollView>
        )}

        {(isMultiPickup ? firstStopReady : showDestinations) && (
          <View
            style={[
              styles.footerContainer,
              {
                backgroundColor: theme.background,
                borderTopColor: theme.border,
              },
            ]}
          >
            <Pressable
              disabled={isLoadingCalculatePrice}
              onPress={handleProceed}
              style={{ borderRadius: RADIUS.pill, overflow: "hidden" }}
            >
              <LinearGradient
                colors={ctaGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.ctaBar}
              >
                <LinearGradient
                  colors={[accent, accent]}
                  style={styles.ctaCircle}
                >
                  <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
                </LinearGradient>
                <AppText
                  size={15}
                  weight="bold"
                  color={ctaTextColor}
                  style={{ flex: 1, marginLeft: 12, color: ctaTextColor }}
                >
                  {isLoadingCalculatePrice
                    ? "Calculating..."
                    : isMultiPickup
                      ? `Confirm ${pickupStops.length} Pickups → 1 Drop-off`
                      : `Confirm Destinations (${destinations.length})`}
                </AppText>
                <View
                  style={[
                    styles.ctaCircleOutline,
                    { backgroundColor: ctaArrowBg },
                  ]}
                >
                  <Ionicons
                    name="arrow-forward"
                    size={16}
                    color={ctaArrowColor}
                  />
                </View>
              </LinearGradient>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

// PickupStopCard Component (multiple pickups → one drop-off)
function PickupStopCard({
  stop,
  index,
  theme,
  isDark,
  accent,
  mutedText,
  cardBg,
  inputBg,
  showDelete,
  onDelete,
  onUpdate,
  onClear,
  togglePackage,
  registerRef,
  zIndex,
  onPickSaved,
}: any) {
  const hasAddress = stop.address && stop.latitude !== 0;
  const selectedPackages = stop.selectedPackages || [];
  const isOthersSelected = selectedPackages.includes("Others");
  const stopNumber = String(index + 1).padStart(2, "0");

  return (
    <View
      style={[
        styles.destinationCard,
        {
          backgroundColor: cardBg,
          borderColor: theme.border,
          zIndex,
        },
      ]}
    >
      <View style={styles.cardHeaderRow}>
        <View
          style={[
            styles.stopCountBadge,
            {
              backgroundColor: isDark
                ? "rgba(255,255,255,0.10)"
                : "rgba(17,17,17,0.07)",
            },
          ]}
        >
          <AppText
            size={12}
            weight="bold"
            color={theme.text}
            style={[styles.monoText, { letterSpacing: 0.5 }]}
          >
            PICKUP {stopNumber}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {hasAddress && (
            <Pressable
              onPress={() => onClear(stop.id)}
              accessibilityLabel={`Clear pickup ${index + 1}`}
            >
              <Ionicons name="close-circle" size={18} color={accent} />
            </Pressable>
          )}
          {showDelete && (
            <Pressable
              onPress={() => onDelete(stop.id)}
              accessibilityLabel={`Remove pickup ${index + 1}`}
            >
              <Ionicons name="trash-outline" size={18} color={accent} />
            </Pressable>
          )}
        </View>
      </View>

      <AppText size={14} weight="medium" color={theme.text}>
        Pickup Address
      </AppText>

      <View style={[styles.autocompleteWrap, { zIndex: zIndex + 500 }]}>
        <PlacesInput
          ref={registerRef}
          placeholder="Search pickup (shop, office, home...)"
          onPress={(data: any, details: any) => {
            const lat = details?.geometry?.location?.lat || 0;
            const lng = details?.geometry?.location?.lng || 0;
            onUpdate(stop.id, {
              address: data.description,
              latitude: lat,
              longitude: lng,
              addressError: undefined,
            });
          }}
          query={{
            language: "en",
            components: "country:ng",
            location: PORT_HARCOURT_COORDS,
            radius: PORT_HARCOURT_RADIUS,
            strictbounds: true,
          }}
          fetchDetails={true}
          debounce={350}
          enablePoweredByContainer={false}
          listViewDisplayed="auto"
          keyboardShouldPersistTaps="always"
          textInputProps={{
            placeholderTextColor: mutedText,
            defaultValue: stop.address,
          }}
          styles={{
            container: { flex: 0 },
            textInput: {
              fontFamily: "Lufga-Regular",
              height: 52,
              borderRadius: 16,
              paddingHorizontal: 16,
              backgroundColor: inputBg,
              borderColor: theme.border,
              color: theme.text,
              borderWidth: 1,
              marginTop: 10,
              fontSize: 13,
            },
            listView: {
              position: "absolute",
              top: 66,
              left: 0,
              right: 0,
              backgroundColor: theme.surface,
              borderRadius: 16,
              borderColor: theme.border,
              borderWidth: 1,
              zIndex: zIndex + 1000,
              elevation: 14,
            },
          }}
        />
      </View>

      {stop.addressError && (
        <AppText
          size={12}
          color={(theme as any).danger ?? "#FF3B30"}
          style={{ marginTop: 6 }}
        >
          {stop.addressError}
        </AppText>
      )}

      {!hasAddress && onPickSaved && (
        <SavedPlacesStrip
          role="pickup"
          onSelect={(p) => onPickSaved(stop.id, p)}
        />
      )}

      {hasAddress && (
        <>
          <View style={{ gap: 6, marginTop: 24 }}>
            <AppTextInput
              label="Contact at this pickup (optional)"
              placeholder="Name of the person handing it over"
              value={stop.senderName}
              onChangeText={(val: string) =>
                onUpdate(stop.id, { senderName: val })
              }
            />
            <AppTextInput
              label="Contact phone (optional)"
              placeholder="08012345678"
              keyboardType="phone-pad"
              maxLength={11}
              value={stop.senderPhone}
              error={stop.phoneError}
              onChangeText={(val: string) =>
                onUpdate(stop.id, { senderPhone: val })
              }
            />
            <AppTextInput
              label="Pickup notes (optional)"
              placeholder="e.g. Ask for the blue bag at the counter"
              value={stop.notes}
              maxLength={300}
              onChangeText={(val: string) => onUpdate(stop.id, { notes: val })}
            />
          </View>

          <AppText
            size={14}
            weight="semibold"
            color={theme.text}
            style={{ marginTop: 14, marginBottom: 8 }}
          >
            What's being collected here?
          </AppText>

          <View style={styles.chipContainer}>
            {PACKAGE_OPTIONS.map((opt) => {
              const isSelected = selectedPackages.includes(opt);
              return (
                <Pressable
                  key={opt}
                  onPress={() => togglePackage(stop.id, opt)}
                  style={[
                    styles.packageChip,
                    {
                      backgroundColor: isSelected ? accent : inputBg,
                      borderColor: isSelected ? accent : theme.border,
                    },
                  ]}
                >
                  <AppText
                    size={13}
                    color={isSelected ? "#FFFFFF" : theme.text}
                  >
                    {opt}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {isOthersSelected && (
            <AppTextInput
              label="Please specify"
              placeholder="Describe the item(s)"
              value={stop.otherPackage || ""}
              onChangeText={(val: string) =>
                onUpdate(stop.id, { otherPackage: val })
              }
              containerStyle={{ paddingTop: 28 }}
            />
          )}
        </>
      )}
    </View>
  );
}

// DestinationCard Component
function DestinationCard({
  dest,
  index,
  theme,
  accent,
  accentDim,
  mutedText,
  cardBg,
  inputBg,
  showDelete,
  onDelete,
  onUpdate,
  onClear,
  togglePackage,
  registerRef,
  zIndex,
  onPickSaved,
}: any) {
  const hasAddress = dest.address && dest.latitude !== 0;
  const selectedPackages = dest.selectedPackages || [];
  const isOthersSelected = selectedPackages.includes("Others");
  const stopNumber = String(index + 1).padStart(2, "0");

  return (
    <View
      style={[
        styles.destinationCard,
        {
          backgroundColor: cardBg,
          borderColor: theme.border,
          zIndex,
        },
      ]}
    >
      <View style={styles.cardHeaderRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={[styles.stopCountBadge, { backgroundColor: accentDim }]}>
            <AppText
              size={12}
              weight="bold"
              color={accent}
              style={[styles.monoText, { letterSpacing: 0.5 }]}
            >
              STOP {stopNumber}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {hasAddress && (
            <Pressable onPress={() => onClear(dest.id)}>
              <Ionicons name="close-circle" size={18} color={accent} />
            </Pressable>
          )}
          {showDelete && (
            <Pressable onPress={() => onDelete(dest.id)}>
              <Ionicons name="trash-outline" size={18} color={accent} />
            </Pressable>
          )}
        </View>
      </View>

      <AppText size={14} weight="medium" color={theme.text}>
        Delivery Address
      </AppText>

      <View style={[styles.autocompleteWrap, { zIndex: zIndex + 500 }]}>
        <PlacesInput
          ref={registerRef}
          placeholder="Search delivery location (customer's home, office...)"
          onPress={(data: any, details: any) => {
            const lat = details?.geometry?.location?.lat || 0;
            const lng = details?.geometry?.location?.lng || 0;
            onUpdate(dest.id, {
              address: data.description,
              latitude: lat,
              longitude: lng,
              addressError: undefined,
            });
          }}
          query={{
            language: "en",
            components: "country:ng",
            location: PORT_HARCOURT_COORDS,
            radius: PORT_HARCOURT_RADIUS,
            strictbounds: true,
          }}
          fetchDetails={true}
          debounce={350}
          enablePoweredByContainer={false}
          listViewDisplayed="auto"
          keyboardShouldPersistTaps="always"
          textInputProps={{
            placeholderTextColor: mutedText,
            defaultValue: dest.address,
          }}
          styles={{
            container: { flex: 0 },
            textInput: {
              fontFamily: "Lufga-Regular",
              height: 52,
              borderRadius: 16,
              paddingHorizontal: 16,
              backgroundColor: inputBg,
              borderColor: theme.border,
              color: theme.text,
              borderWidth: 1,
              marginTop: 10,
              fontSize: 13,
            },
            listView: {
              position: "absolute",
              top: 66,
              left: 0,
              right: 0,
              backgroundColor: theme.surface,
              borderRadius: 16,
              borderColor: theme.border,
              borderWidth: 1,
              zIndex: zIndex + 1000,
              elevation: 14,
            },
          }}
        />
      </View>

      {dest.addressError && (
        <AppText
          size={12}
          color={(theme as any).danger ?? "#FF3B30"}
          style={{ marginTop: 6 }}
        >
          {dest.addressError}
        </AppText>
      )}

      {!hasAddress && onPickSaved && (
        <SavedPlacesStrip
          role="dropoff"
          onSelect={(p) => onPickSaved(dest.id, p)}
        />
      )}

      {hasAddress && (
        <>
          <View style={{ gap: 6, marginTop: 24 }}>
            <AppTextInput
              label="Receiver's Phone Number"
              placeholder="08012345678"
              keyboardType="phone-pad"
              maxLength={11}
              value={dest.phoneNumber}
              error={dest.phoneError}
              onChangeText={(val: string) =>
                onUpdate(dest.id, { phoneNumber: val })
              }
            />
            <AppTextInput
              label="Receiver's Name"
              placeholder="Enter name"
              value={dest.receiverName}
              error={dest.nameError}
              onChangeText={(val: string) =>
                onUpdate(dest.id, { receiverName: val })
              }
            />
          </View>

          <AppText
            size={14}
            weight="semibold"
            color={theme.text}
            style={{ marginTop: 14, marginBottom: 8 }}
          >
            What's in this delivery?
          </AppText>

          <View style={styles.chipContainer}>
            {PACKAGE_OPTIONS.map((opt) => {
              const isSelected = selectedPackages.includes(opt);
              return (
                <Pressable
                  key={opt}
                  onPress={() => togglePackage(dest.id, opt)}
                  style={[
                    styles.packageChip,
                    {
                      backgroundColor: isSelected ? accent : inputBg,
                      borderColor: isSelected ? accent : theme.border,
                    },
                  ]}
                >
                  <AppText
                    size={13}
                    color={isSelected ? "#FFFFFF" : theme.text}
                  >
                    {opt}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {isOthersSelected && (
            <AppTextInput
              label="Please specify"
              placeholder="Describe the item(s)"
              value={dest.otherPackage || ""}
              onChangeText={(val: string) =>
                onUpdate(dest.id, { otherPackage: val })
              }
              containerStyle={{
                paddingTop: 28,
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  modeTrack: {
    flexDirection: "row",
    gap: 6,
    padding: 5,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 14,
  },
  modeItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 15,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: Platform.OS === "ios" ? 54 : (StatusBar.currentHeight ?? 24) + 12, // Android is edge-to-edge: clear the status bar
    paddingBottom: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  backButton: { padding: 4 },
  headerTitleWrap: { alignItems: "center" },
  monoText: {
    fontFamily: MONO,
  },
  scrollBody: { padding: 12, paddingBottom: 100 },
  sectionCard: {
    borderRadius: 22,
    padding: 14,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  sectionIconBubble: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  autocompleteWrap: {
    position: "relative",
  },
  titleContainer: { marginBottom: 6, marginTop: 10 },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    alignSelf: "flex-end",
    marginTop: 8,
  },
  destinationCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 18,
  },
  stopConnector: {
    height: 16,
    marginLeft: 30,
    marginBottom: -6,
    borderLeftWidth: 2,
    borderStyle: "dashed",
    opacity: 0.55,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  stopCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  chipContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  packageChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 30,
    borderWidth: 1,
  },
  addStopButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderStyle: "dashed",
    borderRadius: 120,
    paddingVertical: 15,
    gap: 8,
  },
  footerContainer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
    borderTopWidth: 1,
  },
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingLeft: 8,
    paddingRight: 8,
    height: 62,
  },
  ctaCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  ctaCircleOutline: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
});
