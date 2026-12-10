import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { useTheme } from "@/contexts/ThemeContext";
import { themedSheet, tc, tbg, tbd } from "@/theme/themedSheet";
import React, { useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  Modal as RNModal,
  TouchableOpacity,
  Animated,
  Platform,
  ScrollView,
} from "react-native";
import { X, Download } from "lucide-react-native";
import { BlurView } from "expo-blur";
import { AppText } from "@/components/texts/AppText";

/**
 * Same WAYBILL identity as ride-history / choose_an_option: ink + one
 * beacon-orange accent, monospace for anything ticket-like (version
 * numbers, labels, release notes), everything else quiet. Reframed as a
 * "release ticket" — notched card, dashed rules, itemized notes list —
 * instead of a generic bottom-sheet dialog.
 */
const INK = "#111111";
const ACCENT = "#FF0000"; // beacon-orange, matched to the rest of the app
const ACCENT_DIM = "rgba(255,0,0,0.031)";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const PAGE_BG = "#FFFFFF";

export const AppUpdateModal: React.FC<any> = ({
  visible,
  updateData,
  onUpdate,
  onLater,
}) => {
  useTheme(); // re-render when the theme changes
  const slideAnim = useRef(new Animated.Value(500)).current;

  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        damping: 20,
      }).start();
    }
  }, [visible]);

  if (!visible) return null;

  const notes: string[] = updateData?.releaseNotes || [];

  return (
    <RNModal visible={visible} transparent animationType="none">
      <View style={styles.modalOverlay}>
        <BlurBackdrop />

        <Animated.View
          style={[
            styles.sheetWrapper,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          <View style={styles.receiptCard}>
            {/* Ticket Notches */}
            <View style={styles.ticketNotchLeft} />
            <View style={styles.ticketNotchRight} />

            {/* Receipt Header */}
            <View style={styles.receiptHeader}>
              <View>
                <AppText
                  size={10.5}
                  weight="bold"
                  color={tc(ACCENT)}
                  style={[
                    styles.monoText,
                    { letterSpacing: 1.5, marginBottom: 6 },
                  ]}
                >
                  PICKARS · APP UPDATE
                </AppText>
                <View style={styles.iconRow}>
                  <View style={styles.iconBox}>
                    <Download size={20} color={tc(ACCENT)} />
                  </View>
                </View>
              </View>

              {!updateData?.forceUpdate && (
                <TouchableOpacity
                  onPress={onLater}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <X size={22} color={tc("#00000060")} />
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.dashedLine} />

            {/* Title + description (scrolls when the release notes are long) */}
            <ScrollView style={styles.bodyScroll} bounces={false} showsVerticalScrollIndicator={false}>
            <View style={styles.receiptBody}>
              <AppText
                size={19}
                weight="bold"
                color={tc(INK)}
                style={{ marginBottom: 8 }}
              >
                {updateData?.title}
              </AppText>
              <AppText
                size={14}
                weight="regular"
                color={tc("#666")}
                style={{ lineHeight: 20 }}
              >
                {updateData?.description}
              </AppText>

              {notes.length > 0 && (
                <>
                  <View
                    style={[
                      styles.dashedLine,
                      { marginTop: 20, marginBottom: 14 },
                    ]}
                  />
                  <AppText
                    size={11.5}
                    weight="bold"
                    color={tc("#00000060")}
                    style={[
                      styles.monoText,
                      { letterSpacing: 1, marginBottom: 10 },
                    ]}
                  >
                    WHAT'S INCLUDED
                  </AppText>
                  {notes.map((note, i) => (
                    <View key={i} style={styles.noteRow}>
                      <AppText
                        size={12.5}
                        weight="bold"
                        color={tc(ACCENT)}
                        style={[styles.monoText, { width: 20 }]}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </AppText>
                      <AppText
                        size={14}
                        weight="medium"
                        color={tc(INK)}
                        style={{ flex: 1 }}
                      >
                        {note}
                      </AppText>
                    </View>
                  ))}
                </>
              )}
            </View>
            </ScrollView>

            <View style={styles.dashedLine} />

            {/* Footer / actions */}
            <View style={styles.receiptFooter}>
              <TouchableOpacity style={styles.updateButton} onPress={onUpdate}>
                <AppText
                  size={15}
                  weight="bold"
                  color={tc("#FFF")}
                  style={[styles.monoText, { letterSpacing: 0.5 }]}
                >
                  UPDATE NOW
                </AppText>
              </TouchableOpacity>

              {!updateData?.forceUpdate && (
                <TouchableOpacity style={styles.laterButton} onPress={onLater}>
                  <AppText size={14} weight="bold" color={tc(INK)}>
                    Maybe Later
                  </AppText>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </Animated.View>
      </View>
    </RNModal>
  );
};

const styles = themedSheet({
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetWrapper: {
    maxHeight: "85%",
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === "ios" ? 40 : 24,
  },

  monoText: { fontFamily: MONO },

  bodyScroll: { flexGrow: 0, flexShrink: 1 },
  receiptCard: {
    flexShrink: 1,
    backgroundColor: "#FFF",
    borderRadius: 20,
    position: "relative",
    overflow: "hidden",
  },
  ticketNotchLeft: {
    position: "absolute",
    left: -10,
    bottom: 92,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PAGE_BG,
    zIndex: 10,
  },
  ticketNotchRight: {
    position: "absolute",
    right: -10,
    bottom: 92,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PAGE_BG,
    zIndex: 10,
  },

  receiptHeader: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ACCENT_DIM,
    justifyContent: "center",
    alignItems: "center",
  },

  dashedLine: {
    borderWidth: 1,
    borderColor: "#66666644",
    borderStyle: "dashed",
    marginHorizontal: -10,
    height: 0,
  },

  receiptBody: {
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  noteRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },

  receiptFooter: {
    backgroundColor: "#FF000007",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    gap: 12,
  },
  updateButton: {
    paddingVertical: 16,
    borderRadius: 48,
    backgroundColor: ACCENT,
    alignItems: "center",
  },
  laterButton: {
    paddingVertical: 14,
    borderRadius: 48,
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1.2,
    borderColor: "rgba(23,20,15,0.14)",
  },
});
