import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { TrackingCode, trackingCodeOf } from "@/components/ui/TrackingCode";
import { useTheme } from "@/contexts/ThemeContext";
import { themedSheet, tc, tbg, tbd } from "@/theme/themedSheet";
import React, { useRef, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppText } from "@/components/texts/AppText";
import { Ionicons } from "@expo/vector-icons";
import ViewShot from "react-native-view-shot";
import * as Sharing from "expo-sharing";

const INK = "#111111";
const ACCENT = "#FF0000";
const PAGE_BG = "#FFFFFF";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});

const TOOTH = 12;

// Torn-paper edge — a row of little triangles colored to match the page,
// so the card silhouette reads as ripped off a roll rather than a rounded
// card. Used at the very top of the ticket (the bottom already had its own
// scallop row, kept as-is).
const TornEdge = ({ flip }: { flip?: boolean }) => {
  const teeth = new Array(18).fill(0);
  return (
    <View
      style={[styles.tornRow, flip && { transform: [{ rotate: "180deg" }] }]}
    >
      {teeth.map((_, i) => (
        <View key={i} style={styles.tornTooth} />
      ))}
    </View>
  );
};

const ReceiptScreen = () => {
  useTheme(); // re-render when the theme changes
  const router = useRouter();
  const { rideData } = useLocalSearchParams();
  const viewShotRef = useRef<ViewShot>(null);
  const [isSharing, setIsSharing] = useState(false);

  const ride = rideData ? JSON.parse(rideData as string) : null;

  const {
    trackingId,
    totalPrice = 0,
    paid,
    customer,
    pickup,
    deliveryDropoff,
    createdAt,
  } = ride || {};

  const formatDate = (dateString: string) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const formatTime = (dateString: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const capitalize = (str: string) =>
    str ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase() : "";

  const breakdown = paid?.breakdown;
  const amount = breakdown
    ? Number(breakdown.fare || totalPrice || 0) - Number(breakdown.voucherDiscount || 0)
    : Number(totalPrice || paid?.details?.amount || 0);
  const ngnStr = (n: number) => "\u20A6" + Number(n || 0).toLocaleString("en-NG");
  const cardLast4 = paid?.details?.last4 || paid?.details?.cardLast4;
  const dateSource = paid?.timestamp || createdAt;
  const isPaid = Boolean(paid) || amount > 0;

  const handleShare = async () => {
    if (!viewShotRef.current?.capture || isSharing) return;
    try {
      setIsSharing(true);
      const uri = await viewShotRef.current.capture();
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(uri, {
          mimeType: "image/png",
          dialogTitle: "Share Receipt",
          UTI: "public.png",
        });
      }
    } catch (error) {
      console.log("Share receipt error:", error);
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={["top"]} style={styles.safeHeader}>
        <View style={styles.headerContent}>
          <GlassBackButton style={styles.iconButton} />
          <AppText
            size={10}
            weight="bold"
            color={tc(ACCENT)}
            style={[styles.monoText, { letterSpacing: 2 }]}
          >
            RECEIPT
          </AppText>
          <TouchableOpacity
            onPress={handleShare}
            style={styles.iconButton}
            disabled={isSharing}
          >
            <Ionicons name="share-outline" size={22} color={tc(INK)} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        <ViewShot
          ref={viewShotRef}
          options={{ format: "png", quality: 1, result: "tmpfile" }}
        >
          <View style={styles.ticketWrapper}>
            <TornEdge />

            <View style={styles.card}>
              {/* Header */}
              <View style={styles.cardHeader}>
                <Image
                  source={require("../../../assets/images/icon.png")}
                  style={styles.logo}
                  resizeMode="contain"
                />
                <AppText
                  size={20}
                  weight="bold"
                  color={tc(INK)}
                  style={{ marginTop: 16 }}
                >
                  Thank you
                </AppText>
                <AppText
                  size={13}
                  color={tc("#8E8E93")}
                  style={[
                    styles.monoText,
                    { marginTop: 4, textAlign: "center", letterSpacing: 0.5 },
                  ]}
                >
                  ORDER RECEIVED {"\u2022"} {formatDate(dateSource)}
                </AppText>
              </View>

              {isPaid && (
                <View style={styles.paidStamp} pointerEvents="none">
                  <AppText
                    size={13}
                    weight="bold"
                    color={tc(ACCENT)}
                    style={[styles.monoText, { letterSpacing: 3 }]}
                  >
                    PAID
                  </AppText>
                </View>
              )}

              {/* Notch + dashed line */}
              <View style={styles.notchRow}>
                <View style={[styles.notch, styles.notchLeft]} />
                <View style={styles.dashedLine} />
                <View style={[styles.notch, styles.notchRight]} />
              </View>

              {/* Details */}
              <View style={styles.cardBody}>
                <View style={styles.ledgerRow}>
                  <AppText size={12.5} color={tc("#8E8E93")} style={styles.monoText}>
                    TRACKING CODE
                  </AppText>
                  <View style={styles.dotLeader} />
                  <TrackingCode ride={ride} variant="compact" label={null} />
                </View>

                <View style={styles.ledgerRow}>
                  <AppText size={12.5} color={tc("#8E8E93")} style={styles.monoText}>
                    DATE
                  </AppText>
                  <View style={styles.dotLeader} />
                  <AppText
                    size={13}
                    weight="bold"
                    color={tc(INK)}
                    style={styles.monoText}
                  >
                    {formatDate(dateSource)}
                  </AppText>
                </View>

                <View style={styles.ledgerRow}>
                  <AppText size={12.5} color={tc("#8E8E93")} style={styles.monoText}>
                    TIME
                  </AppText>
                  <View style={styles.dotLeader} />
                  <AppText
                    size={13}
                    weight="bold"
                    color={tc(INK)}
                    style={styles.monoText}
                  >
                    {formatTime(dateSource)}
                  </AppText>
                </View>

                <View style={styles.ledgerRow}>
                  <AppText size={12.5} color={tc("#8E8E93")} style={styles.monoText}>
                    STATUS
                  </AppText>
                  <View style={styles.dotLeader} />
                  <AppText
                    size={13}
                    weight="bold"
                    color={tc(isPaid ? ACCENT : INK)}
                    style={styles.monoText}
                  >
                    {isPaid ? "PAID" : "PENDING"}
                  </AppText>
                </View>

                {customer ? (
                  <View style={styles.paymentBox}>
                    <View style={styles.cardIconWrap}>
                      <Ionicons name="person" size={18} color={tc("#636366")} />
                    </View>
                    <View>
                      <AppText size={14} weight="semibold" color={tc(INK)}>
                        {capitalize(customer?.firstName)}{" "}
                        {capitalize(customer?.lastName)}
                      </AppText>
                      <AppText
                        size={13}
                        color={tc("#8E8E93")}
                        style={[styles.monoText, { marginTop: 2 }]}
                      >
                        {customer?.phoneNumber || "N/A"}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                {cardLast4 ? (
                  <View style={styles.paymentBox}>
                    <View style={styles.cardIconWrap}>
                      <Ionicons name="card" size={18} color={tc("#636366")} />
                    </View>
                    <View>
                      <AppText size={14} weight="semibold" color={tc(INK)}>
                        Card Payment
                      </AppText>
                      <AppText
                        size={13}
                        color={tc("#8E8E93")}
                        style={[styles.monoText, { marginTop: 2 }]}
                      >
                        {"\u2022\u2022\u2022\u2022"} {cardLast4}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                <View style={styles.routeBlock}>
                  <AppText
                    size={12}
                    color={tc("#8E8E93")}
                    style={[styles.monoText, styles.label]}
                  >
                    ROUTE
                  </AppText>
                  <View style={styles.routeRow}>
                    <Ionicons name="ellipse" size={8} color={tc(INK)} />
                    <AppText size={14} color={tc(INK)} style={styles.routeText}>
                      {pickup?.pickupAddress || "N/A"}
                    </AppText>
                  </View>
                  <View style={styles.routeConnector} />
                  <View style={styles.routeRow}>
                    <Ionicons name="square" size={8} color={tc(INK)} />
                    <AppText size={14} color={tc(INK)} style={styles.routeText}>
                      {deliveryDropoff?.[0]?.dropoffAddress ||
                        deliveryDropoff?.[0]?.deliveryAddress}
                    </AppText>
                  </View>
                </View>
              </View>

              {/* Double rule before the total, receipt-style */}
              <View style={styles.doubleRuleWrap}>
                <View style={styles.doubleRule} />
                <View style={[styles.doubleRule, { marginTop: 3 }]} />
              </View>

              {!!breakdown &&
                [
                  ["FARE", ngnStr(breakdown.fare)],
                  breakdown.voucherDiscount > 0 ? [`VOUCHER ${breakdown.voucherCode || ""}`.trim(), "-" + ngnStr(breakdown.voucherDiscount)] : null,
                  breakdown.walletApplied > 0 ? ["PICKARS COINS", ngnStr(breakdown.walletApplied)] : null,
                  breakdown.paystackAmount > 0 ? [String(paid?.paymentMethod || "CARD").replace(/_/g, " ").toUpperCase(), ngnStr(breakdown.paystackAmount)] : null,
                ]
                  .filter(Boolean)
                  .map((row: any) => (
                    <View key={row[0]} style={[styles.totalRow, { paddingVertical: 4 }]}>
                      <AppText size={11.5} color={tc("#8E8E93")} style={[styles.monoText, { letterSpacing: 1.2 }]}>
                        {row[0]}
                      </AppText>
                      <AppText size={13} color={tc(INK)} style={styles.monoText}>
                        {row[1]}
                      </AppText>
                    </View>
                  ))}

              <View style={styles.totalRow}>
                <AppText
                  size={13}
                  weight="bold"
                  color={tc(INK)}
                  style={[styles.monoText, { letterSpacing: 1.5 }]}
                >
                  TOTAL PAID
                </AppText>
                <AppText
                  size={22}
                  weight="bold"
                  color={tc(ACCENT)}
                  style={styles.monoText}
                >
                  {"\u20A6"}
                  {amount.toLocaleString("en-NG")}
                </AppText>
              </View>

              {/* Dashed divider before barcode */}
              <View style={styles.dashedDividerFull} />

              {/* Barcode */}
              <View style={styles.barcodeSection}>
                <View style={styles.barcodeContainer}>
                  {Array.from({ length: 42 }).map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.barcodeLine,
                        {
                          width: i % 5 === 0 ? 2.5 : 1.5,
                          height: i % 3 === 0 ? 46 : 34,
                        },
                      ]}
                    />
                  ))}
                </View>
                <AppText
                  size={12}
                  color={tc("#8E8E93")}
                  style={[
                    styles.monoText,
                    { textAlign: "center", marginTop: 8, letterSpacing: 3 },
                  ]}
                >
                  {trackingCodeOf(ride) || trackingId || "N/A"}
                </AppText>
                <AppText
                  size={10}
                  color={tc("#C7C7CC")}
                  style={[
                    styles.monoText,
                    { textAlign: "center", marginTop: 10, letterSpacing: 1.5 },
                  ]}
                >
                  {"* * *"} THANK YOU FOR RIDING WITH US {"* * *"}
                </AppText>
              </View>
            </View>

            {/* Scalloped bottom edge */}
            <View style={styles.scallopRow}>
              {Array.from({ length: 12 }).map((_, i) => (
                <View key={i} style={styles.scallop} />
              ))}
            </View>
          </View>
        </ViewShot>

        <AppText
          size={12}
          color={tc("#AEAEB2")}
          style={[styles.monoText, styles.footerText]}
        >
          THIS IS A COMPUTER-GENERATED RECEIPT{"\n"}NO SIGNATURE REQUIRED
        </AppText>
      </ScrollView>
    </View>
  );
};

const styles = themedSheet({
  container: { flex: 1, backgroundColor: PAGE_BG },
  safeHeader: { backgroundColor: PAGE_BG },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  iconButton: { padding: 6 },

  monoText: { fontFamily: MONO },

  scrollView: { padding: 20, paddingBottom: 100 },

  ticketWrapper: { alignItems: "center", backgroundColor: PAGE_BG },

  /* Torn top edge */
  tornRow: {
    flexDirection: "row",
    width: "100%",
    height: TOOTH,
    overflow: "hidden",
    marginBottom: -1,
  },
  tornTooth: {
    flex: 1,
    aspectRatio: 1,
    backgroundColor: "#FFFFFF",
    transform: [{ rotate: "45deg" }],
    marginLeft: -TOOTH / 2,
    marginTop: TOOTH / 2,

  },

  card: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    paddingTop: 28,
    paddingBottom: 24,

  },

  cardHeader: { alignItems: "center", paddingHorizontal: 24 },
  logo: { width: 48, height: 48 },

  paidStamp: {
    position: "absolute",
    top: 18,
    right: 20,
    borderWidth: 2,
    borderColor: ACCENT,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    transform: [{ rotate: "-10deg" }],
    opacity: 0.85,
  },

  notchRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    marginTop: 28,
  },
  notch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: PAGE_BG,
  },
  notchLeft: { marginLeft: -12 },
  notchRight: { marginRight: -12 },
  dashedLine: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E5EA",
    borderStyle: "dashed",
    marginHorizontal: 4,
  },

  cardBody: { paddingHorizontal: 24, paddingTop: 24 },

  label: { marginBottom: 4, letterSpacing: 0.6 },

  ledgerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 10,
  },
  dotLeader: {
    flex: 1,
    marginHorizontal: 6,
    borderBottomWidth: 1,
    borderStyle: "dotted",
    borderColor: "#D1D1D6",
    marginBottom: 3,
  },

  paymentBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7F7F8",
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
  },
  cardIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EFEFF1",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  routeBlock: { marginTop: 20 },
  routeRow: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  routeText: { marginLeft: 10, flex: 1 },
  routeConnector: {
    width: 1,
    height: 14,
    backgroundColor: "#E5E5EA",
    marginLeft: 4,
  },

  doubleRuleWrap: { marginTop: 24, marginHorizontal: 24 },
  doubleRule: {
    height: 1,
    backgroundColor: INK,
  },

  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    marginTop: 14,
  },

  dashedDividerFull: {
    height: 1,
    borderWidth: 1,
    borderColor: "#E5E5EA",
    borderStyle: "dashed",
    marginTop: 24,
    marginHorizontal: 24,
  },

  barcodeSection: { marginTop: 24, paddingHorizontal: 24 },
  barcodeContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-end",
    gap: 2,
  },
  barcodeLine: { backgroundColor: INK },

  scallopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    marginTop: -10,
    paddingHorizontal: 6,
  },
  scallop: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PAGE_BG,
  },

  footerText: {
    textAlign: "center",
    marginTop: 24,
    paddingHorizontal: 30,
    lineHeight: 18,
  },
});

export default ReceiptScreen;
