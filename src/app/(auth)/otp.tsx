import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import React, { useState, useRef, useEffect } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  Modal,
  Animated,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";

import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { useToast } from "@/contexts/ToastContext";
import { useAppDispatch } from "@/store/hooks";
import { resendOtp } from "@/store/slices/auth";
import { verifyAccount } from "@/store/slices/user";
import { saveAuthToken, saveUser } from "@/services/storage/authStorage";
import { useAuth } from "@/contexts/AuthContext";

// Pickars "dispatch slip" design tokens — shared with Signup/Home/RideDetail/Earnings
const PAPER_BG = "#FFFFFF";
const INK = "#111111";
const ACCENT = "#FF0000";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const RADIUS = { pill: 999 };

const LOCK_KEY = "device_otp_lock_until";

const OtpVerificationScreen = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { phoneNumber, dialCode } = useLocalSearchParams<{
    phoneNumber?: string;
    dialCode?: string;
  }>();

  const { theme, isDark } = useTheme();
  const { addToast } = useToast();
  const { login } = useAuth();

  const [otp, setOtp] = useState("");
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const [verificationError, setVerificationError] = useState<string | null>(
    null,
  );
  const [isLocked, setIsLocked] = useState(false);
  const [lockMessage, setLockMessage] = useState<string>("");
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [lockUntil, setLockUntil] = useState<Date | null>(null);
  const [timeLeft, setTimeLeft] = useState<string>("");

  const otpInputRef = useRef<TextInput>(null);

  // ---- Animation refs ----
  const stampRotate = useRef(new Animated.Value(-1)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const ctaScale = useRef(new Animated.Value(1)).current;
  const boxScales = useRef(
    [0, 1, 2, 3, 4, 5].map(() => new Animated.Value(1)),
  ).current;
  const lockStampScale = useRef(new Animated.Value(0)).current;

  // Ink-stamp entrance for the "VERIFICATION" badge
  useEffect(() => {
    Animated.spring(stampRotate, {
      toValue: 0,
      friction: 6,
      tension: 60,
      useNativeDriver: true,
    }).start();
  }, []);

  // ==================== PERSISTENT LOCK CHECK ON MOUNT ====================
  useEffect(() => {
    const checkLockStatus = async () => {
      try {
        const lockedUntilStr = await SecureStore.getItemAsync(LOCK_KEY);
        if (lockedUntilStr) {
          const lockedDate = new Date(lockedUntilStr);
          if (lockedDate > new Date()) {
            setIsLocked(true);
            setLockUntil(lockedDate);
            setLockMessage("Too many wrong OTP attempts. Device is locked.");
          } else {
            await SecureStore.deleteItemAsync(LOCK_KEY);
          }
        }
      } catch (e) {
        console.error("Failed to read lock status", e);
      }
    };

    checkLockStatus();
  }, []);

  // Stamp pops in whenever the lock modal appears
  useEffect(() => {
    if (isLocked) {
      lockStampScale.setValue(0);
      Animated.spring(lockStampScale, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }).start();
    }
  }, [isLocked]);

  // Lock Countdown
  useEffect(() => {
    if (!isLocked || !lockUntil) return;

    const interval = setInterval(() => {
      const now = new Date();
      const diff = lockUntil.getTime() - now.getTime();

      if (diff <= 0) {
        setIsLocked(false);
        setLockUntil(null);
        setTimeLeft("");
        SecureStore.deleteItemAsync(LOCK_KEY);
      } else {
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        setTimeLeft(`${hours}h ${minutes}m`);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isLocked, lockUntil]);

  // Resend Timer
  useEffect(() => {
    if (timer > 0) {
      const interval = setInterval(() => setTimer((t) => t - 1), 1000);
      return () => clearInterval(interval);
    } else {
      setCanResend(true);
    }
  }, [timer]);

  // Save lock persistently
  const saveLockToStorage = async (until: Date) => {
    try {
      await SecureStore.setItemAsync(LOCK_KEY, until.toISOString());
    } catch (e) {
      console.error("Failed to save lock to SecureStore", e);
    }
  };

  const triggerShake = () => {
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, {
        toValue: 1,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: -1,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 1,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 0,
        duration: 60,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const popBox = (index: number) => {
    const anim = boxScales[index];
    if (!anim) return;
    anim.setValue(1.18);
    Animated.spring(anim, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  const handleOtpChange = (value: string) => {
    const prevLength = otp.length;
    setOtp(value);
    if (value.length > prevLength) {
      popBox(value.length - 1);
    }
  };

  const handleResend = async () => {
    if (!canResend || !phoneNumber || isResending || isLocked) return;

    setIsResending(true);
    setVerificationError(null);

    try {
      const result = await dispatch(
        resendOtp({ phoneNumber: phoneNumber as string }),
      ).unwrap();

      addToast("OTP sent successfully", "success", "Check your phone");
      setTimer(60);
      setCanResend(false);
      setOtp("");
      setAttemptsLeft(result?.attemptsLeft ?? null);
    } catch (error: any) {
      const status = error?.status || error?.payload?.status;
      const msg =
        error?.message || error?.payload?.message || "Failed to resend OTP";

      if (status === 423) {
        const lockTime = new Date(Date.now() + 5 * 60 * 60 * 1000); // 5 hours
        setIsLocked(true);
        setLockUntil(lockTime);
        setLockMessage(msg);
        await saveLockToStorage(lockTime);
        addToast(msg, "error");
      } else {
        addToast(msg, "error");
      }
      triggerShake();
    } finally {
      setIsResending(false);
    }
  };

  const handleVerify = async () => {
    const enteredOtp = otp.trim();
    if (enteredOtp.length !== 6) {
      addToast("Please enter all 6 digits", "error");
      triggerShake();
      return;
    }

    setIsLoading(true);
    setVerificationError(null);

    try {
      const payload = await dispatch(
        verifyAccount({ phoneNumber: phoneNumber as string, otp: enteredOtp }),
      ).unwrap();

      const { accessToken, user } = payload;
      await Promise.all([saveAuthToken(accessToken), saveUser(user)]);
      await login(accessToken, user);

      // Clear lock on success
      await SecureStore.deleteItemAsync(LOCK_KEY);

      addToast("Verification Successful", "success", "Welcome to Pickars!");
      if (router.canDismiss()) router.dismissAll();
      router.replace("/(tabs)/home");
    } catch (error: any) {
      const status = error?.status || error?.payload?.status;
      const msg =
        error?.message ||
        error?.payload?.message ||
        "Invalid OTP. Please try again.";

      if (status === 423) {
        const lockTime = new Date(Date.now() + 5 * 60 * 60 * 1000);
        setIsLocked(true);
        setLockUntil(lockTime);
        setLockMessage(msg);
        await saveLockToStorage(lockTime);
      } else {
        setVerificationError(msg);
      }
      addToast(msg, "error");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleCtaPressIn = () => {
    Animated.spring(ctaScale, { toValue: 0.96, useNativeDriver: true }).start();
  };
  const handleCtaPressOut = () => {
    Animated.spring(ctaScale, {
      toValue: 1,
      friction: 4,
      useNativeDriver: true,
    }).start();
  };

  const otpArray = otp.split("");
  const isDisabled = otp.length !== 6 || isLoading || isLocked;

  const colors = {
    border: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
    surface: isDark ? "#121212" : "#F4F4F4",
  };

  const shakeTranslate = shakeAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: [-8, 8],
  });

  const stampSpin = stampRotate.interpolate({
    inputRange: [-1, 0],
    outputRange: ["-8deg", "0deg"],
  });

  const lockStampSpin = "-10deg";

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      {/* Page header — matches Signup's circular icon-button language */}
      <View style={styles.pageHeader}>
        <GlassBackButton style={styles.ctaCircleOutline} />

        <AppText
          size={15}
          weight="bold"
          color={tc(INK)}
          style={{ letterSpacing: 1.5 }}
        >
          VERIFY YOUR NUMBER
        </AppText>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View style={{ transform: [{ rotate: stampSpin }] }}>
            <View style={styles.stepBadge}>
              <AppText
                size={15}
                weight="bold"
                color={tc(ACCENT)}
                style={{ letterSpacing: 1.5 }}
              >
                VERIFICATION
              </AppText>
            </View>
          </Animated.View>

          <AppText
            weight="bold"
            size={26}
            color={theme.text}
            style={styles.title}
          >
            Enter the code
          </AppText>

          <AppText size={14} color={theme.gray} style={styles.subtitle}>
            We sent a 6-digit code to{" "}
            <AppText size={14} weight="bold" color={theme.text}>
              {dialCode || "+234"} {phoneNumber}
            </AppText>
          </AppText>

          {/* Perforated waybill-style divider */}
          <View
            style={[styles.dashedDivider, { borderColor: tbd(colors.border, "border") }]}
          />

          {/* Error / Lock Message */}
          {(verificationError || (isLocked && lockMessage)) && (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: `${ACCENT}15`,
                  borderColor: `${ACCENT}40`,
                },
              ]}
            >
              <Ionicons name="alert-circle-outline" size={18} color={tc(ACCENT)} />
              <AppText size={13} color={tc(ACCENT)} style={styles.errorText}>
                {isLocked ? lockMessage : verificationError}
              </AppText>
            </View>
          )}

          <Animated.View
            style={{ transform: [{ translateX: shakeTranslate }] }}
          >
            <Pressable
              style={styles.otpContainer}
              onPress={() => otpInputRef.current?.focus()}
            >
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <Animated.View
                  key={index}
                  style={[
                    styles.otpBox,
                    {
                      borderColor: isDark ? theme.inputBorder : tbd("#66666675"),
                    },
                  ]}
                >
                  <AppText
                    style={[
                      styles.otpText,
                      { color: theme.text, fontFamily: MONO },
                    ]}
                  >
                    {otpArray[index] || ""}
                  </AppText>
                </Animated.View>
              ))}
            </Pressable>
          </Animated.View>

          <TextInput
            ref={otpInputRef}
            style={[[{ fontFamily: "Lufga-Regular" }, styles.hiddenInput], { letterSpacing: 0 }]}
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            onChangeText={handleOtpChange}
            autoFocus
            autoCorrect={false}
            importantForAutofill="no"
          />

          {/* Resend Section */}
          <Pressable
            style={styles.resendContainer}
            onPress={handleResend}
            disabled={!canResend || isResending || isLocked}
          >
            <AppText size={13} color={theme.gray}>
              Didn't get the code?{" "}
            </AppText>
            <AppText
              size={13}
              color={tc(isLocked ? theme.gray : canResend ? ACCENT : theme.gray)}
              weight="bold"
              style={
                canResend && !isLocked
                  ? { textDecorationLine: "underline" }
                  : undefined
              }
            >
              {isLocked
                ? "Account temporarily locked"
                : isResending
                  ? "Sending…"
                  : canResend
                    ? "Resend OTP"
                    : `Resend in ${timer}s`}
            </AppText>
          </Pressable>
        </ScrollView>

        {/* Footer — pill CTA bar, matching Signup */}
        <View
          style={[
            styles.footerContainer,
            { backgroundColor: theme.background, borderColor: tbd(colors.border, "border") },
          ]}
        >
          <Animated.View
            style={{
              transform: [{ scale: ctaScale }],
              // opacity: isDisabled ? 0.5 : 1,
            }}
          >
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleVerify}
              onPressIn={handleCtaPressIn}
              onPressOut={handleCtaPressOut}
              disabled={isDisabled}
              style={{ borderRadius: RADIUS.pill, overflow: "hidden" }}
            >
              <View style={[styles.ctaBar, { backgroundColor: tbg(INK, "INK") }]}>
                <View style={[styles.ctaCircle, { backgroundColor: tbg(ACCENT, "ACCENT") }]}>
                  <Ionicons name="checkmark" size={17} color={tc("#FFFFFF")} />
                </View>
                <AppText
                  size={15}
                  weight="bold"
                  color={tc("#FFFFFF")}
                  style={{ flex: 1, marginLeft: 14 }}
                >
                  {isLoading ? "Verifying…" : "Verify OTP"}
                </AppText>
                <View style={styles.ctaCircleOutline}>
                  <Ionicons name="arrow-forward" size={16} color={tc(INK)} />
                </View>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>

      {/* ==================== LOCK MODAL — "rejection stamp" ==================== */}
      <Modal visible={isLocked} transparent animationType="fade" statusBarTranslucent onRequestClose={() => undefined /* locked: Android back can't dismiss it */}>
        <View style={styles.modalOverlay}>
          <BlurBackdrop />
          <View
            style={[
              styles.modalContent,
              { backgroundColor: tbg(colors.surface, "surface"), borderColor: tbd(colors.border, "border") },
            ]}
          >
            <View
              style={[
                styles.dashedDivider,
                styles.modalTopDivider,
                { borderColor: tbd(colors.border, "border") },
              ]}
            />

            <Animated.View
              style={{
                transform: [
                  { scale: lockStampScale },
                  { rotate: lockStampSpin },
                ],
              }}
            >
              <View style={[styles.lockStamp, { borderColor: tbd(ACCENT, "ACCENT") }]}>
                <Ionicons name="lock-closed" size={30} color={tc(ACCENT)} />
                <AppText
                  size={11}
                  weight="bold"
                  color={tc(ACCENT)}
                  style={{ letterSpacing: 2, marginTop: 4 }}
                >
                  LOCKED
                </AppText>
              </View>
            </Animated.View>

            <AppText
              weight="bold"
              size={20}
              color={theme.text}
              style={{ marginTop: 22, textAlign: "center" }}
            >
              Too Many Wrong Attempts
            </AppText>
            <AppText
              size={14}
              color={theme.gray}
              style={{ textAlign: "center", marginTop: 8, lineHeight: 20 }}
            >
              Your device has been locked for security.
            </AppText>

            <View
              style={[
                styles.lockTimerBox,
                {
                  borderColor: tbd(colors.border, "border"),
                  backgroundColor: theme.background,
                },
              ]}
            >
              <AppText
                size={11}
                weight="bold"
                color={theme.gray}
                style={{ letterSpacing: 1.5, marginBottom: 4 }}
              >
                TIME REMAINING
              </AppText>
              <AppText
                weight="bold"
                size={30}
                color={tc(INK)}
                style={{ fontFamily: MONO }}
              >
                {timeLeft}
              </AppText>
            </View>

            <AppText
              size={12}
              color={theme.gray}
              style={{ textAlign: "center", marginTop: 16, lineHeight: 18 }}
            >
              This lock is saved on your device.{"\n"}You can try again once the
              timer ends.
            </AppText>

            <View
              style={[
                styles.dashedDivider,
                styles.modalBottomDivider,
                { borderColor: tbd(colors.border, "border") },
              ]}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = themedSheet({
  container: { flex: 1 },
  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 24,
  },
  stepBadge: {
    alignSelf: "flex-start",
    borderRadius: 20,
    marginBottom: 14,
  },
  title: { marginBottom: 6 },
  subtitle: { marginBottom: 20, lineHeight: 20 },
  dashedDivider: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    marginBottom: 20,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 18,
    gap: 8,
  },
  errorText: { flex: 1, fontWeight: "500" },
  otpContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 28,
  },
  otpBox: {
    width: 50,
    height: 58,
    borderRadius: 14,
    borderWidth: 0.3,
    justifyContent: "center",
    alignItems: "center",
  },
  otpText: { fontSize: 22, fontWeight: "bold" },
  hiddenInput: { position: "absolute", width: 0, height: 0, opacity: 0 },
  resendContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginBottom: 20,
  },
  footerContainer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 16 : 20,
    borderTopWidth: 1,
  },
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    height: 60,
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
    backgroundColor: "#FFFFFF",
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  modalContent: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 28,
    alignItems: "center",
  },
  modalTopDivider: { width: "100%", marginBottom: 20 },
  modalBottomDivider: { width: "100%", marginTop: 20, marginBottom: 0 },
  lockStamp: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    justifyContent: "center",
    alignItems: "center",
  },
  lockTimerBox: {
    marginTop: 20,
    width: "100%",
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
});

export default OtpVerificationScreen;
