import React, { useRef, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppText } from "@/components/texts/AppText";
import { Ionicons } from "@expo/vector-icons";
import ViewShot from "react-native-view-shot";
import * as Sharing from "expo-sharing";

const ReceiptScreen = () => {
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

  const amount = Number(totalPrice || paid?.details?.amount || 0);
  const cardLast4 = paid?.details?.last4 || paid?.details?.cardLast4;
  const dateSource = paid?.timestamp || createdAt;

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
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.iconButton}
          >
            <Ionicons name="arrow-back" size={22} color="#17140F" />
          </TouchableOpacity>
          <AppText size={17} weight="bold" color="#17140F">
            Receipt
          </AppText>
          <TouchableOpacity
            onPress={handleShare}
            style={styles.iconButton}
            disabled={isSharing}
          >
            <Ionicons name="share-outline" size={22} color="#17140F" />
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
                  color="#17140F"
                  style={{ marginTop: 16 }}
                >
                  Thank you
                </AppText>
                <AppText
                  size={14}
                  color="#8E8E93"
                  style={{ marginTop: 4, textAlign: "center" }}
                >
                  Your ride payment has been received
                </AppText>
              </View>

              {/* Notch + dashed line */}
              <View style={styles.notchRow}>
                <View style={[styles.notch, styles.notchLeft]} />
                <View style={styles.dashedLine} />
                <View style={[styles.notch, styles.notchRight]} />
              </View>

              {/* Details */}
              <View style={styles.cardBody}>
                <View style={styles.rowBetween}>
                  <View>
                    <AppText size={12} color="#8E8E93" style={styles.label}>
                      TRACKING ID
                    </AppText>
                    <AppText size={15} weight="semibold" color="#17140F">
                      {trackingId || "N/A"}
                    </AppText>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <AppText size={12} color="#8E8E93" style={styles.label}>
                      AMOUNT
                    </AppText>
                    <AppText size={15} weight="semibold" color="#17140F">
                      {"\u20A6"}
                      {amount.toLocaleString("en-NG")}
                    </AppText>
                  </View>
                </View>

                <View>
                  <AppText size={12} color="#8E8E93" style={styles.label}>
                    DATE & TIME
                  </AppText>
                  <AppText size={15} weight="semibold" color="#17140F">
                    {formatDate(dateSource)} {"\u2022"} {formatTime(dateSource)}
                  </AppText>
                </View>

                {customer ? (
                  <View style={styles.paymentBox}>
                    <View style={styles.cardIconWrap}>
                      <Ionicons name="person" size={18} color="#636366" />
                    </View>
                    <View>
                      <AppText size={14} weight="semibold" color="#17140F">
                        {capitalize(customer?.firstName)}{" "}
                        {capitalize(customer?.lastName)}
                      </AppText>
                      <AppText
                        size={13}
                        color="#8E8E93"
                        style={{ marginTop: 2 }}
                      >
                        {customer?.phoneNumber || "N/A"}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                {cardLast4 ? (
                  <View style={styles.paymentBox}>
                    <View style={styles.cardIconWrap}>
                      <Ionicons name="card" size={18} color="#636366" />
                    </View>
                    <View>
                      <AppText size={14} weight="semibold" color="#17140F">
                        Card Payment
                      </AppText>
                      <AppText
                        size={13}
                        color="#8E8E93"
                        style={{ marginTop: 2 }}
                      >
                        {"\u2022\u2022\u2022\u2022"} {cardLast4}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                <View style={styles.routeBlock}>
                  <AppText size={12} color="#8E8E93" style={styles.label}>
                    ROUTE
                  </AppText>
                  <View style={styles.routeRow}>
                    <Ionicons name="ellipse" size={8} color="#17140F" />
                    <AppText size={14} color="#17140F" style={styles.routeText}>
                      {pickup?.pickupAddress || "N/A"}
                    </AppText>
                  </View>
                  <View style={styles.routeConnector} />
                  <View style={styles.routeRow}>
                    <Ionicons name="square" size={8} color="#17140F" />
                    <AppText size={14} color="#17140F" style={styles.routeText}>
                      {deliveryDropoff?.[0]?.dropoffAddress ||
                        deliveryDropoff?.[0]?.deliveryAddress}
                    </AppText>
                  </View>
                </View>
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
                  color="#8E8E93"
                  style={{
                    textAlign: "center",
                    marginTop: 8,
                    letterSpacing: 3,
                  }}
                >
                  {trackingId || "N/A"}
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

        <AppText size={12} color="#AEAEB2" style={styles.footerText}>
          This is a computer-generated receipt. No signature required.
        </AppText>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F4F4F4" },
  safeHeader: { backgroundColor: "#F4F4F4" },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  iconButton: { padding: 6 },

  scrollView: { padding: 20, paddingBottom: 100 },

  ticketWrapper: { alignItems: "center", backgroundColor: "#F4F4F4" },

  card: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingTop: 32,
    paddingBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },

  cardHeader: { alignItems: "center", paddingHorizontal: 24 },
  logo: { width: 48, height: 48 },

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
    backgroundColor: "#F4F4F4",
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

  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },

  paymentBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7F7F8",
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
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

  dashedDividerFull: {
    height: 1,
    borderWidth: 1,
    borderColor: "#E5E5EA",
    borderStyle: "dashed",
    marginTop: 28,
    marginHorizontal: 24,
  },

  barcodeSection: { marginTop: 24, paddingHorizontal: 24 },
  barcodeContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-end",
    gap: 2,
  },
  barcodeLine: { backgroundColor: "#17140F" },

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
    backgroundColor: "#F4F4F4",
  },

  footerText: { textAlign: "center", marginTop: 24, paddingHorizontal: 30 },
});

export default ReceiptScreen;
