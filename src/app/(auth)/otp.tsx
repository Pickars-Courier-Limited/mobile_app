import React, { useState, useRef, useEffect } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { RoundedButton } from "@/components/buttons/RoundedButton";
import { useToast } from "@/contexts/ToastContext";
import { useDispatch } from "react-redux";
import { AppDispatch } from "@/api/store";
import { resendOtp } from "@/api/auth/auth.slice";
import { verifyAccount } from "@/api/User/userSlice";
import { saveAuthToken, saveUser } from "@/api/authStorage";
import { useAuth } from "@/contexts/AuthContext";

const OtpVerificationScreen = () => {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const { phoneNumber } = useLocalSearchParams<{ phoneNumber?: string }>();

  const { theme, isDark, toggleTheme } = useTheme();
  const { addToast } = useToast();

  const [otp, setOtp] = useState("");
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(
    null
  );

  const otpInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (timer > 0) {
      const interval = setInterval(() => setTimer((t) => t - 1), 1000);
      return () => clearInterval(interval);
    } else {
      setCanResend(true);
    }
  }, [timer]);

  const handleResend = async () => {
    if (!canResend || !phoneNumber || isResending) return;
    setIsResending(true);
    setVerificationError(null);
    try {
      await dispatch(
        resendOtp({ phoneNumber: phoneNumber as string })
      ).unwrap();
      addToast("OTP sent successfully", "success", "Check your phone");
      setTimer(60);
      setCanResend(false);
      setOtp("");
    } catch (error: any) {
      addToast(error?.message || "Failed to resend OTP", "error");
    } finally {
      setIsResending(false);
    }
  };
  const { login } = useAuth();
  const handleVerify = async () => {
    const enteredOtp = otp.trim();
    if (enteredOtp.length !== 6) {
      addToast("Please enter all 6 digits", "error");
      return;
    }
    setIsLoading(true);
    setVerificationError(null);
    try {
      const payload = await dispatch(
        verifyAccount({ phoneNumber: phoneNumber as string, otp: enteredOtp })
      ).unwrap();
      const { accessToken, user } = payload;
      await Promise.all([saveAuthToken(accessToken), saveUser(user)]);

      await login(accessToken, user);

      addToast("Verification Successful", "success", "Welcome to Pickars!");
      router.dismissAll(); // Close all stacked screens
      router.replace("/(tabs)/home"); // Replace with fresh tabs
    } catch (error: any) {
      const msg = error?.message || "Invalid OTP, Please try again.";
      setVerificationError(msg);
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const otpArray = otp.split("");

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.headerButton}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </Pressable>
          <Pressable onPress={toggleTheme} style={styles.headerButton}>
            <AppText weight="bold" color={theme.primary} size={17}>
              Pickars
            </AppText>
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <AppText
            weight="bold"
            size={28}
            color={theme.text}
            style={styles.title}
          >
            Verify Account
          </AppText>
          <AppText size={16} color={theme.gray} style={styles.subtitle}>
            Enter the 6-digit code sent to +234 {phoneNumber}
          </AppText>

          {verificationError && (
            <AppText color="red" style={styles.errorText}>
              {verificationError}
            </AppText>
          )}

          <Pressable
            style={styles.otpContainer}
            onPress={() => otpInputRef.current?.focus()}
          >
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <View
                key={index}
                style={[
                  styles.otpBox,
                  {
                    backgroundColor: isDark ? theme.card : "#FFFFFF",
                    borderColor: otpArray[index]
                      ? theme.primary
                      : isDark
                      ? theme.border
                      : "#E5E7EB",
                  },
                ]}
              >
                <AppText style={[styles.otpText, { color: theme.text }]}>
                  {otpArray[index] || ""}
                </AppText>
              </View>
            ))}
          </Pressable>

          <TextInput
            ref={otpInputRef}
            style={styles.hiddenInput}
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            onChangeText={setOtp}
            autoFocus
          />

          <Pressable
            style={styles.resendContainer}
            onPress={handleResend}
            disabled={!canResend || isResending}
          >
            <AppText color={canResend ? theme.primary : theme.gray}>
              {isResending
                ? "Sending..."
                : canResend
                ? "Resend OTP"
                : `Resend in ${timer}s`}
            </AppText>
          </Pressable>
        </ScrollView>

        <View style={styles.buttonContainer}>
          <RoundedButton
            title="Verify OTP"
            onPress={handleVerify}
            disabled={otp.length !== 6 || isLoading}
            isLoading={isLoading}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  headerButton: { padding: 8 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 40 },
  title: { marginBottom: 8 },
  subtitle: { marginBottom: 40 },
  errorText: { marginBottom: 12, textAlign: "left" },
  otpContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 40,
  },
  otpBox: {
    width: 50,
    height: 60,
    borderRadius: 16,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  otpText: { fontSize: 24, fontWeight: "bold" },
  hiddenInput: { position: "absolute", width: 0, height: 0, opacity: 0 },
  resendContainer: { alignItems: "flex-start", marginBottom: 30 },
  buttonContainer: { paddingHorizontal: 24, paddingBottom: 24 },
});

export default OtpVerificationScreen;
