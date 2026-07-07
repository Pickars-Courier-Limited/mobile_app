import { useState, useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  Dimensions,
} from "react-native";
import { WebView } from "react-native-webview";
import { useRouter, useLocalSearchParams } from "expo-router";
import axios from "axios";

import { BaseUrl } from "@/api/baseurl";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "@/components/texts/AppText";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

interface ShimmerProps {
  width?: string | number;
  height?: number;
  borderRadius?: number;
}

const ShimmerLoader: React.FC<ShimmerProps> = ({
  width = "100%",
  height = 20,
  borderRadius = 12,
}) => {
  const shimmerAnimatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerAnimatedValue, {
        toValue: 1,
        duration: 1500,
        useNativeDriver: true,
      })
    );
    shimmerAnimation.start();
    return () => shimmerAnimation.stop();
  }, [shimmerAnimatedValue]);

  // Translate across the full dynamic bounds of the element
  const translateX = shimmerAnimatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-SCREEN_WIDTH, SCREEN_WIDTH],
  });

  return (
    <View style={[styles.shimmerWrapper, { width, height, borderRadius }]}>
      <Animated.View
        style={[
          styles.shimmerEffect,
          {
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
};

const PaymentPage: React.FC = () => {
  const router = useRouter();
  const { rideRouteID, totalPriceFetchedFromAsyncStorage, email } =
    useLocalSearchParams();

  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [ref, setRef] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Bottom Modals
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [modalErrorMessage, setModalErrorMessage] = useState("");

  useEffect(() => {
    if (rideRouteID && totalPriceFetchedFromAsyncStorage && email) {
      handlePaystackPayment();
    } else {
      setError("Missing required payment details (Ride ID, Amount or Email)");
      setLoading(false);
    }
  }, [rideRouteID, totalPriceFetchedFromAsyncStorage, email]);

  const handlePaystackPayment = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await axios.post(
        `${BaseUrl}/api/payment/create-paystack-payment`,
        {
          email: email,
          amount: totalPriceFetchedFromAsyncStorage,
          callback_url: `${BaseUrl}/api/payment/verify-payment/${rideRouteID}`,
          orderID: rideRouteID,
        }
      );

      if (response?.status === 200 && response.data?.checkout_url) {
        const { checkout_url, reference } = response.data;
        setCheckoutUrl(checkout_url);
        setRef(reference);
        setModalVisible(true);
      } else {
        setError("Failed to get payment link. Please try again.");
      }
    } catch (err: any) {
      setError(
        "Unable to connect to payment gateway. Please check your internet."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleWebViewNavigation = async (navState: any) => {
    if (navState.url.includes("verify-payment")) {
      setModalVisible(false);

      try {
        const verificationUrl = `${BaseUrl}/api/payment/verify-payment/${rideRouteID}?trxref=${ref}&reference=${ref}`;
        const response = await fetch(verificationUrl);
        const data = await response.json();

        if (data.success) {
          router.replace({
            pathname: "/(book)/receipt",
            params: { rideData: JSON.stringify(data.updatedRide) },
          });
        } else {
          setModalErrorMessage(data.message || "Verification failed");
          setShowErrorModal(true);
        }
      } catch (error) {
        setModalErrorMessage("Failed to verify payment. Contact support.");
        setShowErrorModal(true);
      }
    }
  };

  const handleGoBack = () => {
    router.back();
    if (modalVisible) {
      setShowCancelModal(true);
    } else {
      router.back();
    }
  };

  const confirmCancelPayment = () => {
    setShowCancelModal(false);
    setModalVisible(false);
    router.back();
  };

  const handleRetry = () => {
    setError(null);
    handlePaystackPayment();
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#17140F" />
        </TouchableOpacity>
        <AppText size={18} weight="bold" color="#17140F">
          Secure Payment
        </AppText>
        <View style={{ width: 24 }} />
      </View>

      {/* Loading State with Sleek Full-Width Shimmers */}
      {loading && (
        <View style={styles.loadingContainer}>
          <View style={styles.shimmerGroup}>
            <ShimmerLoader width="100%" height={120} borderRadius={16} />
            <ShimmerLoader width="70%" height={20} />
            <ShimmerLoader width="45%" height={16} />
          </View>

          <View style={styles.loadingTextContainer}>
            <AppText
              size={16}
              weight="600"
              color="#17140F"
              style={{ textAlign: "center" }}
            >
              Initializing secure checkout...
            </AppText>
            <AppText
              size={14}
              color="#666666"
              style={{ textAlign: "center", marginTop: 6 }}
            >
              Please do not refresh or close this screen
            </AppText>
          </View>
        </View>
      )}

      {/* Error State */}
      {error && !loading && (
        <View style={styles.centerContent}>
          <Ionicons name="alert-circle-outline" size={64} color="#B3261E" />
          <AppText
            size={18}
            weight="bold"
            color="#B3261E"
            style={styles.errorTitle}
          >
            Payment Initialization Failed
          </AppText>
          <AppText color="#555555" style={styles.errorText}>
            {error}
          </AppText>

          <TouchableOpacity style={styles.retryButton} onPress={handleRetry}>
            <AppText color="#FFFFFF" weight="bold">
              Try Again
            </AppText>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.backButtonText}
            onPress={handleGoBack}
          >
            <AppText color="#B3261E" weight="600">
              Go Back
            </AppText>
          </TouchableOpacity>
        </View>
      )}

      {/* Paystack WebView Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={handleGoBack}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
          {/* WebView Header */}
          <View style={styles.webHeader}>
            <TouchableOpacity
              onPress={handleGoBack}
              style={styles.webBackButton}
            >
              <Ionicons name="close" size={26} color="#17140F" />
            </TouchableOpacity>
            <AppText size={16} weight="bold" color="#17140F">
              Paystack Secure Checkout
            </AppText>
            <View style={{ width: 26 }} />
          </View>

          {checkoutUrl && (
            <WebView
              source={{ uri: checkoutUrl }}
              onNavigationStateChange={handleWebViewNavigation}
              startInLoadingState={true}
              renderLoading={() => (
                <View style={styles.webLoader}>
                  <ShimmerLoader width={60} height={60} borderRadius={30} />
                  <AppText color="#666666" style={{ marginTop: 16 }}>
                    Loading checkout page...
                  </AppText>
                </View>
              )}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              allowsInlineMediaPlayback={true}
            />
          )}
        </SafeAreaView>
      </Modal>

      {/* Cancel Confirmation Bottom Modal */}
      <Modal
        visible={showCancelModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCancelModal(false)}
      >
        <View style={styles.bottomModalOverlay}>
          <View style={styles.bottomModalContent}>
            <AppText size={18} weight="bold" style={styles.modalTitle}>
              Cancel Payment?
            </AppText>
            <AppText style={styles.modalSubtitle}>
              Are you sure you want to cancel this payment transaction?
            </AppText>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelModalButton]}
                onPress={() => setShowCancelModal(false)}
              >
                <AppText weight="600" color="#17140F">
                  No, Continue
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.confirmModalButton]}
                onPress={confirmCancelPayment}
              >
                <AppText weight="600" color="#FFFFFF">
                  Yes, Cancel
                </AppText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Error Bottom Modal */}
      <Modal
        visible={showErrorModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowErrorModal(false)}
      >
        <View style={styles.bottomModalOverlay}>
          <View style={styles.bottomModalContent}>
            <View style={styles.errorIconContainer}>
              <Ionicons name="close-circle" size={54} color="#B3261E" />
            </View>

            <AppText size={18} weight="bold" style={styles.modalTitle}>
              Payment Failed
            </AppText>
            <AppText style={styles.modalSubtitle}>{modalErrorMessage}</AppText>

            <TouchableOpacity
              style={styles.modalPrimaryButton}
              onPress={() => setShowErrorModal(false)}
            >
              <AppText weight="600" color="#FFFFFF">
                Dismiss
              </AppText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8F8F8",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#EEEEEE",
  },
  backButton: {
    padding: 4,
  },
  loadingContainer: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
    justifyContent: "flex-start",
  },
  shimmerGroup: {
    gap: 16,
    alignItems: "center",
    width: "100%",
  },
  loadingTextContainer: {
    marginTop: 40,
    alignItems: "center",
  },
  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  errorTitle: {
    marginTop: 16,
    textAlign: "center",
  },
  errorText: {
    marginTop: 10,
    textAlign: "center",
    lineHeight: 22,
  },
  retryButton: {
    marginTop: 32,
    backgroundColor: "#FF0000",
    width: "100%",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  backButtonText: {
    marginTop: 20,
    padding: 8,
  },
  webHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#EEEEEE",
    paddingTop: 64,
  },
  webBackButton: {
    padding: 4,
  },
  webLoader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },

  // Shimmer Core Layouts
  shimmerWrapper: {
    backgroundColor: "#EBEBEB",
    overflow: "hidden",
    position: "relative",
  },
  shimmerEffect: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 255, 255, 0.6)",
    width: "40%",
  },

  // Bottom Modal Structure
  bottomModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  bottomModalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 48,
  },
  modalTitle: {
    textAlign: "center",
    marginBottom: 8,
    color: "#17140F",
  },
  modalSubtitle: {
    textAlign: "center",
    color: "#666666",
    lineHeight: 22,
    marginBottom: 32,
    paddingHorizontal: 16,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  cancelModalButton: {
    backgroundColor: "#F3F3F3",
  },
  confirmModalButton: {
    backgroundColor: "#FF0000",
  },
  modalPrimaryButton: {
    backgroundColor: "#FF0000",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  errorIconContainer: {
    alignItems: "center",
    marginBottom: 12,
  },
});

export default PaymentPage;
