/**
 * Parcel photos (taken by the rider at pickup) in a themed bottom sheet.
 *  - Grid of thumbnails → tap one for the large viewer inside the same sheet
 *    (swipe / ‹ › between photos, counter, back to all photos).
 *  - "Full screen" hands off to the screen's full-screen viewer AFTER the
 *    sheet has closed (iOS can't show two RN Modals at once).
 * Height is capped by AppBottomModal (85% of the screen) and the body scrolls.
 */
import React, { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppBottomModal } from "@/components/modals/AppBottomModal";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import { MODAL, modalColors } from "@/theme/modals";

export type ParcelPhoto = { id?: string; url: string; uploadedAt?: string };

type Props = {
  visible: boolean;
  photos: ParcelPhoto[];
  onClose: () => void;
  /** Open the full-screen viewer at this index (called once the sheet has closed). */
  onFullScreen?: (index: number) => void;
};

const GAP = 10;
const timeOf = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

export function ParcelPhotosSheet({ visible, photos, onClose, onFullScreen }: Props) {
  const { theme, isDark } = useTheme();
  const c = modalColors(isDark);
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState<number | null>(null); // null = grid
  const fullAfterClose = useRef<number | null>(null);
  const pager = useRef<any>(null); // RN 0.8x ScrollView ref typing

  const innerW = width - MODAL.padding.x * 2;
  const cols = innerW > 520 ? 4 : 3;
  const thumb = Math.floor((innerW - GAP * (cols - 1)) / cols);
  const largeH = Math.min(height * 0.55, innerW * 1.25);

  // Fresh sheet → grid view. Photos removed under us → clamp.
  useEffect(() => {
    if (visible) setIndex(null);
  }, [visible]);
  useEffect(() => {
    if (index !== null && index >= photos.length) setIndex(photos.length ? photos.length - 1 : null);
  }, [photos.length, index]);

  const open = (i: number) => {
    setIndex(i);
    requestAnimationFrame(() => pager.current?.scrollTo({ x: i * innerW, animated: false }));
  };
  const go = (i: number) => {
    if (i < 0 || i >= photos.length) return;
    setIndex(i);
    pager.current?.scrollTo({ x: i * innerW, animated: true });
  };
  const onPage = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / innerW);
    if (i !== index && i >= 0 && i < photos.length) setIndex(i);
  };
  const fullScreen = () => {
    if (index === null || !onFullScreen) return;
    fullAfterClose.current = index;
    onClose();
  };

  const roundBtn = (disabled: boolean) => ({
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: c.inner,
    borderWidth: 1,
    borderColor: c.border,
    opacity: disabled ? 0.35 : 1,
  });

  return (
    <AppBottomModal
      visible={visible}
      onClose={onClose}
      onClosed={() => {
        const i = fullAfterClose.current;
        fullAfterClose.current = null;
        if (i !== null) onFullScreen?.(i);
      }}
    >
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
        {index !== null && (
          <Pressable onPress={() => setIndex(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back to all photos" style={{ marginRight: 10 }}>
            <Ionicons name="chevron-back" size={22} color={theme.text} />
          </Pressable>
        )}
        <AppText size={20} weight="bold" color={theme.text} style={{ flex: 1 }}>
          {index === null ? "Parcel photos" : `Photo ${index + 1} of ${photos.length}`}
        </AppText>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close parcel photos" style={roundBtn(false)}>
          <Ionicons name="close" size={20} color={theme.text} />
        </Pressable>
      </View>
      <AppText size={13} color={theme.textSecondary} style={{ marginBottom: 16 }}>
        {index === null
          ? `Taken by your rider at pickup · ${photos.length} photo${photos.length === 1 ? "" : "s"}. Tap one to view it.`
          : timeOf(photos[index]?.uploadedAt)
            ? `Taken at ${timeOf(photos[index]?.uploadedAt)}`
            : "Taken by your rider at pickup"}
      </AppText>

      {photos.length === 0 ? (
        <View style={{ alignItems: "center", paddingVertical: 32 }}>
          <Ionicons name="camera-outline" size={28} color={theme.muted} />
          <AppText size={13} color={theme.muted} style={{ marginTop: 8 }}>
            No photos yet.
          </AppText>
        </View>
      ) : index === null ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
          {photos.map((p, i) => (
            <Pressable
              key={p.id ?? p.url}
              onPress={() => open(i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Parcel photo ${i + 1}`}
              style={{ width: thumb, height: thumb, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: c.border, backgroundColor: c.inner }}
            >
              <Image source={{ uri: p.url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
            </Pressable>
          ))}
        </View>
      ) : (
        <View>
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onPage}
            style={{ width: innerW, borderRadius: 18, backgroundColor: isDark ? "#000000" : "#FFFFFF", borderWidth: 1, borderColor: c.border }}
            contentOffset={{ x: index * innerW, y: 0 }}
          >
            {photos.map((p, i) => (
              <Pressable
                key={p.id ?? p.url}
                onPress={onFullScreen ? fullScreen : undefined}
                accessibilityLabel={`Parcel photo ${i + 1} of ${photos.length}`}
                style={{ width: innerW, height: largeH, alignItems: "center", justifyContent: "center" }}
              >
                <Image source={{ uri: p.url }} style={{ width: innerW, height: largeH }} resizeMode="contain" />
              </Pressable>
            ))}
          </ScrollView>

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 }}>
            <Pressable onPress={() => go(index - 1)} disabled={index === 0} accessibilityRole="button" accessibilityLabel="Previous photo" style={roundBtn(index === 0)}>
              <Ionicons name="chevron-back" size={20} color={theme.text} />
            </Pressable>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {photos.map((p, i) => (
                <View key={p.id ?? p.url} style={{ width: i === index ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? theme.primary : c.border }} />
              ))}
            </View>
            <Pressable
              onPress={() => go(index + 1)}
              disabled={index === photos.length - 1}
              accessibilityRole="button"
              accessibilityLabel="Next photo"
              style={roundBtn(index === photos.length - 1)}
            >
              <Ionicons name="chevron-forward" size={20} color={theme.text} />
            </Pressable>
          </View>

          {onFullScreen && (
            <Pressable
              onPress={fullScreen}
              accessibilityRole="button"
              accessibilityLabel="View full screen"
              style={{ marginTop: 14, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: c.inner, borderWidth: 1, borderColor: c.border }}
            >
              <Ionicons name="expand-outline" size={16} color={theme.text} />
              <AppText size={13} weight="semibold" color={theme.text}>
                Full screen
              </AppText>
            </Pressable>
          )}
        </View>
      )}
    </AppBottomModal>
  );
}
