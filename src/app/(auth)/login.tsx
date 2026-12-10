import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { tbd, tbg, tc, themedSheet } from "@/theme/themedSheet";
import { useRef, useState, useEffect } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  TextInput,
  FlatList,
  Modal,
  Platform,
  KeyboardAvoidingView,
  Animated,
  Easing,
  Dimensions,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { useToast } from "@/contexts/ToastContext";
import { useAppDispatch } from "@/store/hooks";
import { loginUser } from "@/store/slices/auth";

const PAPER_BG = "#FFFFFF";
const INK = "#111111";
const ACCENT = "#FF0000";
const RADIUS = { pill: 999 };
const SCREEN_HEIGHT = Dimensions.get("window").height;

type Country = {
  name: string;
  iso: string;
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

const LoginScreen = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { theme, isDark } = useTheme();
  const { addToast } = useToast();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [loading, setLoading] = useState(false);

  const [selectedCountry, setSelectedCountry] = useState<Country>(COUNTRIES[0]);
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");

  const stampRotate = useRef(new Animated.Value(-1)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const ctaScale = useRef(new Animated.Value(1)).current;
  const modalBackdropOpacity = useRef(new Animated.Value(0)).current;
  const modalTranslateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  useEffect(() => {
    Animated.spring(stampRotate, {
      toValue: 0,
      friction: 6,
      tension: 60,
      useNativeDriver: true,
    }).start();
  }, []);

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

  const cleanPhoneNumber = (num: string) => num.trim().replace(/\s+/g, "");

  const handleSendOtp = async () => {
    setLoading(true);
    const cleanNumber = cleanPhoneNumber(phoneNumber);
    if (cleanNumber.length < 7) {
      addToast(
        "Please enter a complete phone number",
        "error",
        "Invalid Number",
      );
      triggerShake();
      setLoading(false);
      return;
    }
    try {
      await dispatch(loginUser({ phoneNumber: cleanNumber })).unwrap();
      addToast("OTP sent to your phone", "success", "Check your phone");
      router.push({
        pathname: "/otp",
        params: {
          phoneNumber: cleanNumber,
          dialCode: selectedCountry.dialCode,
        },
      });
    } catch (error: any) {
      addToast(error?.message || "Failed to send OTP", "error");
      triggerShake();
    } finally {
      setLoading(false);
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
  const isDisabled = loading || cleanPhoneNumber(phoneNumber).length < 7;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <View style={styles.pageHeader}>
        <GlassBackButton style={styles.ctaCircleOutline} />
        <AppText
          size={15}
          weight="bold"
          color={tc(INK)}
          style={{ letterSpacing: 1.5 }}
        >
          SIGN IN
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
                SIGN IN
              </AppText>
            </View>
          </Animated.View>

          <AppText
            weight="bold"
            size={26}
            color={theme.text}
            style={styles.title}
          >
            Welcome back
          </AppText>
          <AppText size={14} color={theme.gray} style={styles.subtitle}>
            Sign in with your phone number to continue
          </AppText>

          <View
            style={[styles.dashedDivider, { borderColor: tbd(colors.border, "border") }]}
          />

          <Animated.View
            style={{ transform: [{ translateX: shakeTranslate }] }}
          >
            <View style={styles.inputGroup}>
              <AppText size={12} color={theme.gray} style={styles.label}>
                PHONE NUMBER
              </AppText>
              <View
                style={[
                  styles.combinedPhoneInput,
                  {
                    backgroundColor: tbg("transparent"),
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
                  <AppText style={styles.countryCodeText} color={theme.text}>
                    {selectedCountry.dialCode}
                  </AppText>
                  <Ionicons name="chevron-down" size={14} color={theme.gray} />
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
                  onChangeText={setPhoneNumber}
                  autoCorrect={false}
                  importantForAutofill="no"
                />
              </View>
            </View>
          </Animated.View>
        </ScrollView>

        <View
          style={[
            styles.footerContainer,
            { backgroundColor: theme.background, borderColor: tbd(colors.border, "border") },
          ]}
        >
          <Animated.View
            style={{
              width: "100%",
              transform: [{ scale: ctaScale }],
              //opacity: isDisabled ? 0.5 : 1,
            }}
          >
            <TouchableOpacity
              onPress={handleSendOtp}
              onPressIn={handleCtaPressIn}
              onPressOut={handleCtaPressOut}
              disabled={isDisabled}
              style={{
                borderRadius: RADIUS.pill,
                overflow: "hidden",
                width: "100%",
              }}
            >
              <View style={[styles.ctaBar, { backgroundColor: tbg(INK, "INK") }]}>
                <View style={[styles.ctaCircle, { backgroundColor: tbg(ACCENT, "ACCENT") }]}>
                  {loading ? (
                    <ActivityIndicator size="small" color={tc("#FFFFFF")} />
                  ) : (
                    <Ionicons name="paper-plane" size={17} color={tc("#FFFFFF")} />
                  )}
                </View>

                <AppText
                  size={15}
                  weight="bold"
                  color={tc("#FFFFFF")}
                  style={{ flex: 1, marginLeft: 14 }}
                >
                  {loading ? "Sending OTP..." : "Send OTP"}
                </AppText>

                <View style={styles.ctaCircleOutline}>
                  <Ionicons name="arrow-forward" size={16} color={tc(INK)} />
                </View>
              </View>
            </TouchableOpacity>
          </Animated.View>

          <Pressable
            style={styles.signupLink}
            onPress={() => router.push("/signup")}
          >
            <AppText color={theme.gray} size={14}>
              Don't have an account?{" "}
              <AppText color={tc(ACCENT)} weight="bold">
                Sign Up
              </AppText>
            </AppText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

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
              backgroundColor: theme.background,
              transform: [{ translateY: modalTranslateY }],
            },
          ]}
        >
          <View style={styles.modalHandle} />
          <View style={styles.modalHeaderRow}>
            <AppText
              size={16}
              weight="bold"
              color={theme.text}
              style={{ letterSpacing: 0.5 }}
            >
              SELECT COUNTRY
            </AppText>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={closeCountryPicker}
              style={[
                styles.ctaCircleOutline,
                { width: 34, height: 34, borderRadius: 17 },
              ]}
            >
              <Ionicons name="close" size={16} color={tc(INK)} />
            </TouchableOpacity>
          </View>
          <View
            style={[
              styles.modalSearchBox,
              { backgroundColor: tbg("transparent"), borderColor: isDark ? theme.inputBorder : tbd(colors.border, "border") },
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
                  activeOpacity={0.7}
                  style={styles.modalCountryRow}
                  onPress={() => handleSelectCountry(item)}
                >
                  <Image
                    source={{ uri: `https://flagcdn.com/w40/${item.iso}.png` }}
                    style={styles.modalFlag}
                  />
                  <AppText
                    size={15}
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
                style={{ textAlign: "center", paddingVertical: 24 }}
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
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 24,
  },
  stepBadge: { alignSelf: "flex-start", borderRadius: 20, marginBottom: 14 },
  title: { marginBottom: 6 },
  subtitle: { marginBottom: 20, lineHeight: 20 },
  dashedDivider: { borderTopWidth: 1, borderStyle: "dashed", marginBottom: 24 },
  inputGroup: { marginBottom: 18 },
  label: { marginBottom: 6, letterSpacing: 0.5, fontWeight: "600" },
  combinedPhoneInput: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    height: 56,
  },
  countryCodeContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 10,
    borderRightWidth: 1,
    gap: 6,
  },
  flag: { width: 22, height: 16, borderRadius: 3 },
  countryCodeText: { fontSize: 15, fontWeight: "600" },
  phoneInput: { flex: 1, paddingVertical: 10, paddingHorizontal: 10 },
  footerContainer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 16 : 20,
    borderTopWidth: 1,
    width: "100%",
  },
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    height: 60,
    width: "100%",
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
  signupLink: { marginTop: 18, alignItems: "center" },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(23,20,15,0.65)",
  },
  modalSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: SCREEN_HEIGHT * 0.75,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 32 : 20,
  },
  modalHandle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(23,20,15,0.15)",
    marginBottom: 14,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    height: 48,
    gap: 8,
  },
  modalSearchInput: { flex: 1, paddingVertical: 8 },
  modalItemDivider: { borderTopWidth: 1 },
  modalCountryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  modalFlag: { width: 26, height: 18, borderRadius: 3 },
});

export default LoginScreen;
