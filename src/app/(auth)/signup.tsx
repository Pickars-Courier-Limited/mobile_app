import  { useState } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Linking,
  Image,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";

import { AppText } from "@/components/texts/AppText";
import { AppInput } from "@/components/inputs/AppInput";
import { RoundedButton } from "@/components/buttons/RoundedButton";
import { useToast } from "@/contexts/ToastContext";

// Redux
import { useDispatch } from "react-redux";
import { AppDispatch } from "@/api/store";
import { registerUser } from "@/api/auth/auth.slice";

const SignupScreen = () => {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const { theme, toggleTheme, isDark } = useTheme();
  const { addToast } = useToast();

  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [referralCode, setReferralCode] = useState(""); // optional
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const splitFullName = (name: string) => {
    const trimmed = name.trim();
    const parts = trimmed.split(/\s+/);
    return {
      firstName: parts[0] || "",
      lastName: parts.slice(1).join(" ") || "",
    };
  };

  const validateStep = (currentStep: number): boolean => {
    if (currentStep === 1) {
      if (fullName.trim().length < 3) {
        addToast(
          "Please enter your full name (at least 3 characters).",
          "error"
        );
        return false;
      }
    }

    if (currentStep === 2) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        addToast("Please enter a valid email address.", "error");
        return false;
      }

      if (phoneNumber.trim().length < 10) {
        addToast(
          "Please enter a valid phone number (at least 10 digits).",
          "error"
        );
        return false;
      }

      if (!agreedToTerms) {
        addToast("You must agree to the Terms and Privacy Policy.", "error");
        return false;
      }
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateStep(step)) return;

    if (step === 1) {
      setStep(2);
      return;
    }

    // Step 2 - Register
    setIsLoading(true);
    setServerError(null);

    const { firstName, lastName } = splitFullName(fullName);
    const cleanNumber = phoneNumber.trim().replace(/\s+/g, ""); // remove spaces

    try {
      const response = (await dispatch(
        registerUser({
          firstName,
          lastName,
          phoneNumber: cleanNumber,
          countryCode: "+234",
          email,
          referralCode: referralCode || undefined,
        })
      )) as any;

      const payload = response.payload;

      if (payload?.message === "User with this phone number already exists") {
        addToast(
          "This phone number is already registered.",
          "error",
          "Account Exists"
        );
      } else if (
        payload?.message ===
        "Account created successfully, OTP sent for verification"
      ) {
        addToast(
          "Account created! Please verify your phone number.",
          "success",
          "Welcome!"
        );

        router.push({
          pathname: "/(auth)/otp",
          params: { phoneNumber: cleanNumber },
        });
      } else {
        const fallbackMsg =
          payload?.message || "Registration failed. Try again.";
        setServerError(fallbackMsg);
        addToast(fallbackMsg, "error", "Registration Failed");
      }
    } catch (error: any) {
      const errorMsg =
        error?.message ||
        error?.payload?.message ||
        "Network connection failed. Please try again later.";
      setServerError(errorMsg);
      addToast(errorMsg, "error", "Registration Failed");
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
    else router.back();
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.headerButton}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </Pressable>
        <Pressable
          onPress={toggleTheme}
          style={[
            styles.headerButton,
            {
              flexDirection: "row",
              gap: 12,
            },
          ]}
        >
          <AppText weight="bold" color={theme.primary} size={17}>
            Pickars
          </AppText>
          {/* <Ionicons
            name={isDark ? "sunny" : "moon"}
            size={16}
            color={theme.text}
          /> */}
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <AppText
          weight="bold"
          size={28}
          color={theme.text}
          style={styles.title}
        >
          {step === 1 ? "What's your name?" : "Contact Details"}
        </AppText>

        <AppText size={16} color={theme.gray} style={styles.subtitle}>
          {step === 1
            ? "We'll use this to identify you when you send or receive packages."
            : "Enter your email and phone number to receive your verification OTP."}
        </AppText>

        {/* Step 1 */}
        {step === 1 && (
          <View style={styles.stepContainer}>
            <AppText size={15} color={theme.gray} style={styles.label}>
              Full Name
            </AppText>
            <AppInput
              placeholder="Enter your full name"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />
          </View>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <View style={styles.stepContainer}>
            <View style={styles.inputGroup}>
              <AppText size={15} color={theme.gray} style={styles.label}>
                Email Address
              </AppText>
              <AppInput
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
            </View>

            <AppText size={15} color={theme.gray} style={styles.label}>
              Phone Number
            </AppText>

            {/* COMBINED PHONE INPUT - SINGLE BORDER (as requested) */}
            <View
              style={[
                styles.combinedPhoneInput,
                {
                  backgroundColor: theme.background,
                  borderColor: isDark ? "#ffffff12" : "#ddd",
                },
              ]}
            >
              <View style={styles.countryCodeContainer}>
                <Image
                  source={{ uri: "https://flagcdn.com/w40/ng.png" }}
                  style={styles.flag}
                />
                <AppText style={styles.countryCodeText} color={theme.text}>
                  +234
                </AppText>
              </View>

              <TextInput
                style={[
                  styles.phoneInput,
                  {
                    color: theme.text,
                    fontSize: 18,
                    fontFamily: "Lufga-Medium",
                  },
                ]}
                placeholder="801 234 5678"
                placeholderTextColor={theme.gray}
                keyboardType="phone-pad"
                maxLength={11}
                value={phoneNumber}
                onChangeText={setPhoneNumber}
              />
            </View>

            {/* Optional Referral Code */}
            {/* <View style={[styles.inputGroup, { marginTop: 20 }]}>
              <AppText size={15} color={theme.gray} style={styles.label}>
                Referral Code (Optional)
              </AppText>
              <AppInput
                placeholder="Enter referral code"
                value={referralCode}
                onChangeText={setReferralCode}
                autoCapitalize="none"
              />
            </View> */}

            {/* Terms and Conditions */}
            <Pressable
              style={styles.termsContainer}
              onPress={() => setAgreedToTerms(!agreedToTerms)}
            >
              <View
                style={[
                  styles.checkbox,
                  agreedToTerms && styles.checkboxActive,
                ]}
              >
                {agreedToTerms && (
                  <Ionicons name="checkmark" size={16} color="#fff" />
                )}
              </View>
              <AppText size={15} color={theme.gray} style={styles.termsText}>
                I agree to the{" "}
                <AppText
                  color={theme.primary}
                  onPress={() =>
                    Linking.openURL("https://www.pickars.com/app/terms-of-use")
                  }
                >
                  Terms of Use
                </AppText>{" "}
                and{" "}
                <AppText
                  color={theme.primary}
                  onPress={() =>
                    Linking.openURL(
                      "https://www.pickars.com/app/privacy-policy"
                    )
                  }
                >
                  Privacy Policy
                </AppText>
                .
              </AppText>
            </Pressable>
          </View>
        )}

        <View style={styles.buttonContainer}>
          <RoundedButton
            title={step === 2 ? "Create Account" : "Continue"}
            onPress={handleNext}
            disabled={
              isLoading ||
              (step === 2 && (!email || !phoneNumber || !agreedToTerms))
            }
            isLoading={isLoading}
          />
        </View>
      </ScrollView>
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
  headerButton: { paddingVertical: 8 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 40,
  },
  title: { marginBottom: 8 },
  subtitle: { marginBottom: 40 },
  stepContainer: { marginBottom: 40 },
  inputGroup: { marginBottom: 24 },
  label: { marginBottom: 8 },

  /* Combined Phone Input Styles */
  combinedPhoneInput: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 64,
    paddingHorizontal: 12,
    height: 56,
  },
  countryCodeContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 12,
    borderRightWidth: 1,
    borderRightColor: "#ffffff20",
    gap: 6,
  },
  flag: {
    width: 24,
    height: 18,
    borderRadius: 3,
  },
  countryCodeText: {
    fontSize: 16,
    fontWeight: "600",
  },
  phoneInput: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    fontFamily: "Lufga-Regular",
  },

  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: "#ccc",
    borderRadius: 6,
    marginTop: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: { backgroundColor: "#ff0000", borderColor: "#ff0000" },
  termsContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 24,
  },
  termsText: { flex: 1, lineHeight: 22 },
  buttonContainer: {
    flexDirection: "column",
    gap: 12,
    marginTop: "auto",
    width: "100%",
  },
});

export default SignupScreen;
