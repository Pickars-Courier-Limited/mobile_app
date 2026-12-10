import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import { useEffect, useRef, useState } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Linking,
  Image,
  TextInput,
  FlatList,
  Modal,
  Platform,
  KeyboardAvoidingView,
  Animated,
  Easing,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";

import { AppText } from "@/components/texts/AppText";
import { AppInput } from "@/components/inputs/AppInput";
import { useToast } from "@/contexts/ToastContext";

// Redux
import { useAppDispatch } from "@/store/hooks";
import { registerUser } from "@/store/slices/auth";
import { LEGAL_VERSION, PRIVACY_URL, TERMS_URL } from "@/config/legal";

// Pickars "dispatch slip" design tokens — shared with Home/RideDetail/Earnings
const PAPER_BG = "#FFFFFF";
const INK = "#111111";
const ACCENT = "#FF0000";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const RADIUS = { pill: 999 };

const TOTAL_STEPS = 2;
const SCREEN_HEIGHT = Dimensions.get("window").height;

// ---- Country / dial-code list — Nigeria first, then US/Canada + common European countries ----
type Country = {
  name: string;
  iso: string; // ISO-3166 alpha-2, lowercase (for flagcdn)
  dialCode: string;
};

const COUNTRIES: Country[] = [
  { name: "Nigeria", iso: "ng", dialCode: "+234" },
  // { name: "United States", iso: "us", dialCode: "+1" },
  // { name: "Canada", iso: "ca", dialCode: "+1" },
  // { name: "United Kingdom", iso: "gb", dialCode: "+44" },
  // { name: "Ireland", iso: "ie", dialCode: "+353" },
  // { name: "Germany", iso: "de", dialCode: "+49" },
  // { name: "France", iso: "fr", dialCode: "+33" },
  // { name: "Spain", iso: "es", dialCode: "+34" },
  // { name: "Italy", iso: "it", dialCode: "+39" },
  // { name: "Portugal", iso: "pt", dialCode: "+351" },
  // { name: "Netherlands", iso: "nl", dialCode: "+31" },
  // { name: "Belgium", iso: "be", dialCode: "+32" },
  // { name: "Switzerland", iso: "ch", dialCode: "+41" },
  // { name: "Austria", iso: "at", dialCode: "+43" },
  // { name: "Sweden", iso: "se", dialCode: "+46" },
  // { name: "Norway", iso: "no", dialCode: "+47" },
  // { name: "Denmark", iso: "dk", dialCode: "+45" },
  // { name: "Finland", iso: "fi", dialCode: "+358" },
  // { name: "Poland", iso: "pl", dialCode: "+48" },
  // { name: "Greece", iso: "gr", dialCode: "+30" },
];

const SignupScreen = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { theme, isDark } = useTheme();
  const { addToast } = useToast();

  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  // ---- Country picker state ----
  const [selectedCountry, setSelectedCountry] = useState<Country>(COUNTRIES[0]);
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");

  // ---- Animation refs ----
  const progressAnim = useRef(new Animated.Value(1 / TOTAL_STEPS)).current;
  const contentOpacity = useRef(new Animated.Value(1)).current;
  const contentTranslate = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(agreedToTerms ? 1 : 0)).current;
  const ctaScale = useRef(new Animated.Value(1)).current;
  const stampRotate = useRef(new Animated.Value(0)).current;

  // Bottom-modal animation refs
  const modalBackdropOpacity = useRef(new Animated.Value(0)).current;
  const modalTranslateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  // Entrance animation on mount (step badge "stamps" in)
  useEffect(() => {
    stampRotate.setValue(-1);
    Animated.spring(stampRotate, {
      toValue: 0,
      friction: 6,
      tension: 60,
      useNativeDriver: true,
    }).start();
  }, []);

  // Animate progress bar whenever step changes
  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: step / TOTAL_STEPS,
      duration: 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // width animation
    }).start();
  }, [step]);

  // Animate checkbox pop
  useEffect(() => {
    Animated.spring(checkScale, {
      toValue: agreedToTerms ? 1 : 0,
      friction: 4,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [agreedToTerms]);

  const animateStepChange = (nextStep: number) => {
    const direction = nextStep > step ? 1 : -1;
    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(contentTranslate, {
        toValue: -20 * direction,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setStep(nextStep);
      contentTranslate.setValue(20 * direction);
      Animated.parallel([
        Animated.timing(contentOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.spring(contentTranslate, {
          toValue: 0,
          friction: 8,
          tension: 60,
          useNativeDriver: true,
        }),
      ]).start();
    });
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
          "error",
        );
        triggerShake();
        return false;
      }
    }

    if (currentStep === 2) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        addToast("Please enter a valid email address.", "error");
        triggerShake();
        return false;
      }

      if (phoneNumber.trim().length < 7) {
        addToast("Please enter a valid phone number.", "error");
        triggerShake();
        return false;
      }

      if (!agreedToTerms) {
        addToast("You must agree to the Terms and Privacy Policy.", "error");
        triggerShake();
        return false;
      }
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateStep(step)) return;

    if (step === 1) {
      animateStepChange(2);
      return;
    }

    // Step 2 - Register
    setIsLoading(true);
    setServerError(null);

    const { firstName, lastName } = splitFullName(fullName);
    const cleanNumber = phoneNumber.trim().replace(/\s+/g, "");

    try {
      const response = (await dispatch(
        registerUser({
          firstName,
          lastName,
          phoneNumber: cleanNumber,
          countryCode: selectedCountry.dialCode,
          email,
          // The box above must be ticked to get here; the server records it.
          acceptedTerms: true,
          termsVersion: LEGAL_VERSION,
        }),
      )) as any;

      const payload = response.payload;

      if (payload?.message === "User with this phone number already exists") {
        addToast(
          "This phone number is already registered.",
          "error",
          "Account Exists",
        );
        triggerShake();
      } else if (
        payload?.message ===
        "Account created successfully, OTP sent for verification"
      ) {
        addToast(
          "Account created! Please verify your phone number.",
          "success",
          "Welcome!",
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
        triggerShake();
      }
    } catch (error: any) {
      const errorMsg =
        error?.message ||
        error?.payload?.message ||
        "Network connection failed. Please try again later.";
      setServerError(errorMsg);
      addToast(errorMsg, "error", "Registration Failed");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    if (step > 1) animateStepChange(step - 1);
    else router.back();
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

  // ---- Country picker open/close animations ----
  const openCountryPicker = () => {
    setCountrySearch("");
    setCountryPickerVisible(true);
    modalTranslateY.setValue(SCREEN_HEIGHT);
    modalBackdropOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(modalBackdropOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.spring(modalTranslateY, {
        toValue: 0,
        friction: 9,
        tension: 65,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeCountryPicker = () => {
    Animated.parallel([
      Animated.timing(modalBackdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(modalTranslateY, {
        toValue: SCREEN_HEIGHT,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => setCountryPickerVisible(false));
  };

  const handleSelectCountry = (country: Country) => {
    setSelectedCountry(country);
    closeCountryPicker();
  };

  const filteredCountries = COUNTRIES.filter((c) => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.dialCode.replace("+", "").includes(q)
    );
  });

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

  const isDisabled =
    isLoading || (step === 2 && (!email || !phoneNumber || !agreedToTerms));

  const primaryCta = {
    label: step === 2 ? "Create Account" : "Continue",
    icon: (step === 2
      ? "checkmark"
      : "arrow-forward") as keyof typeof Ionicons.glyphMap,
    onPress: handleNext,
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      {/* Page header — circular icon buttons matching the CTA bar language */}
      <View style={[styles.pageHeader]}>
        <GlassBackButton style={styles.ctaCircleOutline} onPress={handleBack} />

        <AppText
          size={15}
          weight="bold"
          color={tc(INK)}
          style={[{ letterSpacing: 1.5 }]}
        >
          CREATE AN ACCOUNT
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
          <View
            style={[
              {
                flexDirection: "row",
                alignItems: "center",
                paddingBottom: 36,
                gap: 12,
              },
            ]}
          >
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: tbg(colors.surface, "surface"), borderColor: tbd(colors.border, "border") },
              ]}
            >
              <Animated.View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: tbg(ACCENT, "ACCENT"),
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0%", "100%"],
                    }),
                  },
                ]}
              />
            </View>
          </View>

          <Animated.View style={{ transform: [{ rotate: stampSpin }] }}>
            <View style={[styles.stepBadge]}>
              <AppText
                size={15}
                weight="bold"
                color={tc(ACCENT)}
                style={[{ letterSpacing: 1.5 }]}
              >
                STEP {step} of {TOTAL_STEPS}
              </AppText>
            </View>
          </Animated.View>

          <Animated.View
            style={{
              opacity: contentOpacity,
              transform: [
                { translateX: contentTranslate },
                { translateX: shakeTranslate },
              ],
            }}
          >
            <AppText
              weight="bold"
              size={26}
              color={theme.text}
              style={styles.title}
            >
              {step === 1 ? "What's your name?" : "Contact & Details"}
            </AppText>

            <AppText size={14} color={theme.gray} style={styles.subtitle}>
              {step === 1
                ? "We'll use this to identify you when you send or receive packages."
                : "Enter your contact info to finish setting up your account."}
            </AppText>

            {serverError && (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: `${ACCENT}15`,
                    borderColor: `${ACCENT}40`,
                  },
                ]}
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={tc(ACCENT)}
                />
                <AppText size={13} color={tc(ACCENT)} style={styles.errorText}>
                  {serverError}
                </AppText>
              </View>
            )}

            {/* Step 1 */}
            {step === 1 && (
              <View style={styles.stepContainer}>
                <View style={styles.inputGroup}>
                  <AppText size={12} color={theme.gray} style={styles.label}>
                    FULL NAME
                  </AppText>
                  <AppInput
                    placeholder="e.g. John Doe"
                    value={fullName}
                    onChangeText={setFullName}
                    autoCapitalize="words"
                  />
                </View>
              </View>
            )}

            {/* Step 2 */}
            {step === 2 && (
              <View style={styles.stepContainer}>
                <View style={styles.inputGroup}>
                  <AppText size={12} color={theme.gray} style={styles.label}>
                    EMAIL ADDRESS
                  </AppText>
                  <AppInput
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={setEmail}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <AppText size={12} color={theme.gray} style={styles.label}>
                    PHONE NUMBER
                  </AppText>
                  <View
                    style={[
                      styles.combinedPhoneInput,
                      {
                        //backgroundColor: colors.surface,
                        borderColor: isDark ? theme.inputBorder : tbd(colors.border, "border"),
                      },
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={[
                        styles.countryCodeContainer,
                        { borderRightColor: tbd(colors.border, "border") },
                      ]}
                      onPress={openCountryPicker}
                    >
                      <Image
                        source={{
                          uri: `https://flagcdn.com/w40/${selectedCountry.iso}.png`,
                        }}
                        style={styles.flag}
                      />
                      <AppText
                        style={styles.countryCodeText}
                        color={theme.text}
                      >
                        {selectedCountry.dialCode}
                      </AppText>
                      <Ionicons
                        name="chevron-down"
                        size={14}
                        color={theme.gray}
                      />
                    </TouchableOpacity>

                    <TextInput
                      style={[[{ fontFamily: "Lufga-Regular" }, [
                        styles.phoneInput,
                        { color: theme.text, fontSize: 16 },
                      ]], { letterSpacing: 0 }]}
                      placeholder="801 234 5678"
                      placeholderTextColor={theme.gray}
                      keyboardType="phone-pad"
                      maxLength={14}
                      value={phoneNumber}
                      autoCorrect={false}
                      importantForAutofill="no"
                      onChangeText={setPhoneNumber}
                    />
                  </View>
                </View>

                {/* Dashed waybill-style divider */}
                <View
                  style={[styles.dashedDivider, { borderColor: tbd(colors.border, "border") }]}
                />

                {/* Terms and Conditions */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.termsContainer}
                  onPress={() => setAgreedToTerms(!agreedToTerms)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: agreedToTerms }}
                  accessibilityLabel="I agree to the Terms of Use and Privacy Policy"
                  hitSlop={6}
                >
                  <View
                    style={[
                      styles.checkbox,
                      { borderColor: tbd(isDark ? "#262626" : "#E5E5E5")},
                      agreedToTerms && {
                        backgroundColor: tbg(ACCENT, "ACCENT"),
                        borderColor: tbd(ACCENT, "ACCENT"),
                      },
                    ]}
                  >
                    <Animated.View
                      style={{ transform: [{ scale: checkScale }] }}
                    >
                      <Ionicons name="checkmark" size={14} color={tc("#fff")} />
                    </Animated.View>
                  </View>
                  <AppText
                    size={13}
                    color={theme.gray}
                    style={styles.termsText}
                  >
                    I agree to the{" "}
                    <AppText
                      color={tc(ACCENT)}
                      weight="bold"
                      accessibilityRole="link"
                      onPress={() => Linking.openURL(TERMS_URL)}
                    >
                      Terms of Use
                    </AppText>{" "}
                    and{" "}
                    <AppText
                      color={tc(ACCENT)}
                      weight="bold"
                      accessibilityRole="link"
                      onPress={() => Linking.openURL(PRIVACY_URL)}
                    >
                      Privacy Policy
                    </AppText>
                    .
                  </AppText>
                </TouchableOpacity>
              </View>
            )}
          </Animated.View>
        </ScrollView>

        {/* Footer — pill CTA bar */}
        <View
          style={[
            styles.footerContainer,
            { backgroundColor: theme.background, borderColor: tbd(colors.border, "border") },
          ]}
        >
          <Animated.View
            style={{
              transform: [{ scale: ctaScale }],
              //  opacity: isDisabled ? 0.5 : 1,
            }}
          >
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={primaryCta.onPress}
              onPressIn={handleCtaPressIn}
              onPressOut={handleCtaPressOut}
              disabled={isDisabled}
              style={{ borderRadius: RADIUS.pill, overflow: "hidden" }}
            >
              <View style={[styles.ctaBar, { backgroundColor: tbg(INK, "INK") }]}>
                <View style={[styles.ctaCircle, { backgroundColor: tbg(ACCENT, "ACCENT") }]}>
                  <Ionicons name={primaryCta.icon} size={17} color={tc("#FFFFFF")} />
                </View>
                <AppText
                  size={15}
                  weight="bold"
                  color={tc("#FFFFFF")}
                  style={{ flex: 1, marginLeft: 14 }}
                >
                  {isLoading ? "Creating account…" : primaryCta.label}
                </AppText>
                <View style={styles.ctaCircleOutline}>
                  <Ionicons name="arrow-forward" size={16} color={tc(INK)} />
                </View>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>

      {/* ---- Country picker bottom modal ---- */}
      <Modal
        visible={countryPickerVisible}
        transparent
        animationType="none"
        onRequestClose={closeCountryPicker}
        statusBarTranslucent
      >
        <BlurBackdrop opacity={modalBackdropOpacity} onPress={closeCountryPicker} />

        <Animated.View
          style={[
            styles.modalSheet,
            {
              backgroundColor: tbg(isDark ? "#121212" : "#F4F4F4", "#F4F4F4"),
              transform: [{ translateY: modalTranslateY }],
            },
          ]}
        >
          <View style={styles.modalHandle} />

          <View style={styles.modalHeaderRow}>
            <AppText
              size={15}
              weight="bold"
              color={theme.text}
              style={{ letterSpacing: 1.2 }}
            >
              SELECT COUNTRY
            </AppText>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={closeCountryPicker}
              style={[
                styles.modalCloseButton,
                {
                  backgroundColor: tbg(isDark ? "rgba(255,255,255,0.08)" : "rgba(23,20,15,0.06)", "rgba(23,20,15,0.06)"),
                },
              ]}
            >
              <Ionicons name="close" size={16} color={theme.text} />
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.modalSearchBox,
              { backgroundColor: tbg(colors.surface, "surface"), borderColor: isDark ? theme.inputBorder : tbd(colors.border, "border") },
            ]}
          >
            <Ionicons name="search" size={16} color={theme.gray} />
            <TextInput
              style={[[{ fontFamily: "Lufga-Regular" }, [
                styles.modalSearchInput,
                { color: theme.text, fontSize: 15 },
              ]], { letterSpacing: 0 }]}
              placeholder="Search country or code"
              placeholderTextColor={theme.gray}
              value={countrySearch}
              onChangeText={setCountrySearch}
              autoCapitalize="none"
              autoCorrect={false}
              importantForAutofill="no"
            />
          </View>

          <FlatList
            data={filteredCountries}
            keyExtractor={(item) => item.iso}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={{ marginTop: 8 }}
            contentContainerStyle={{ paddingBottom: 24 }}
            ItemSeparatorComponent={() => (
              <View
                style={[
                  styles.modalItemDivider,
                  { borderColor: tbd(colors.border, "border") },
                ]}
              />
            )}
            renderItem={({ item }) => {
              const isSelected = item.iso === selectedCountry.iso;
              return (
                <TouchableOpacity
                  activeOpacity={0.6}
                  style={[
                    styles.modalCountryRow,
                    isSelected && {
                      backgroundColor: tbg(isDark ? "rgba(252,4,4,0.12)" : "rgba(255,0,0,0.06)", "rgba(255,0,0,0.06)"),
                      paddingHorizontal: 12,
                      borderRadius: 12,
                    },
                  ]}
                  onPress={() => handleSelectCountry(item)}
                >
                  <Image
                    source={{ uri: `https://flagcdn.com/w40/${item.iso}.png` }}
                    style={styles.modalFlag}
                  />
                  <AppText
                    size={15}
                    weight={isSelected ? "bold" : "regular"}
                    color={theme.text}
                    style={{ flex: 1, marginLeft: 12 }}
                  >
                    {item.name}
                  </AppText>
                  <AppText
                    size={14}
                    weight="bold"
                    color={tc(isSelected ? ACCENT : theme.gray)}
                    style={{ marginRight: isSelected ? 8 : 0 }}
                  >
                    {item.dialCode}
                  </AppText>
                  {isSelected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={tc(ACCENT)}
                    />
                  )}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <AppText
                size={14}
                color={theme.gray}
                style={{ textAlign: "center", paddingVertical: 32 }}
              >
                No matching countries.
              </AppText>
            }
          />
        </Animated.View>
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
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 3 },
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
  monoLabel: { fontFamily: MONO },
  title: { marginBottom: 6 },
  subtitle: { marginBottom: 24, lineHeight: 20 },
  stepContainer: { flex: 1 },
  inputGroup: { marginBottom: 18 },
  label: { marginBottom: 6, letterSpacing: 0.5, fontWeight: "600" },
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
  combinedPhoneInput: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 32,
    paddingHorizontal: 12,
    height: 52,
  },
  countryCodeContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 10,
    borderRightWidth: 1,
    gap: 6,
  },
  flag: { width: 22, height: 16, borderRadius: 3 },
  countryCodeText: { fontSize: 15, fontWeight: "600", letterSpacing: 1.4 },
  phoneInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  dashedDivider: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    marginVertical: 16,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderRadius: 6,
    marginTop: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  termsContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 4,
  },
  termsText: { flex: 1, lineHeight: 20 },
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
  // ---- Country picker modal ----
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  modalSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: SCREEN_HEIGHT * 0.75,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
  },
  modalHandle: {
    alignSelf: "center",
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(128, 128, 128, 0.4)",
    marginBottom: 16,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  modalCloseButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  modalSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
    marginBottom: 8,
  },
  modalSearchInput: { flex: 1, paddingVertical: 8 },
  modalItemDivider: { borderTopWidth: 1, opacity: 0.6 },
  modalCountryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  modalFlag: { width: 26, height: 18, borderRadius: 3 },
});

export default SignupScreen;
