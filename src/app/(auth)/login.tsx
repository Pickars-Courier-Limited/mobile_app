import { useState } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Image,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { RoundedButton } from "@/components/buttons/RoundedButton";
import { useToast } from "@/contexts/ToastContext";
import { useDispatch } from "react-redux";
import { AppDispatch } from "@/api/store";
import { loginUser } from "@/api/auth/auth.slice";

const LoginScreen = () => {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();

  const { theme, toggleTheme, isDark } = useTheme();
  const { addToast } = useToast();

  const [phoneNumber, setPhoneNumber] = useState("");
  const [loading, setLoading] = useState(false);

  const cleanPhoneNumber = (num: string) => num.trim().replace(/\s+/g, "");

  const handleSendOtp = async () => {
    const cleanNumber = cleanPhoneNumber(phoneNumber);
    if (cleanNumber.length < 10) {
      addToast(
        "Please enter a complete phone number",
        "error",
        "Invalid Number"
      );
      return;
    }
    setLoading(true);
    try {
      await dispatch(loginUser({ phoneNumber: cleanNumber })).unwrap();
      addToast("OTP sent to your phone", "success", "Check your phone");
      router.push({ pathname: "/otp", params: { phoneNumber: cleanNumber } });
    } catch (error: any) {
      addToast(error?.message || "Failed to send OTP", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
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
          Welcome Back
        </AppText>
        <AppText size={16} color={theme.gray} style={styles.subtitle}>
          Sign in with your phone number to continue
        </AppText>

        <View style={styles.inputContainer}>
          <View
            style={[
              styles.combinedPhoneInput,
              {
                backgroundColor: "#FFFFFF",
                borderColor: "#E5E7EB",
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
              style={[styles.phoneInput, { color: theme.text }]}
              placeholder="801 234 5678"
              placeholderTextColor={theme.gray}
              keyboardType="phone-pad"
              maxLength={11}
              value={phoneNumber}
              onChangeText={setPhoneNumber}
            />
          </View>
        </View>
      </ScrollView>

      <View style={styles.buttonContainer}>
        <RoundedButton
          title="Send OTP"
          onPress={handleSendOtp}
          disabled={phoneNumber.length < 10 || loading}
          isLoading={loading}
          style={{ width: "100%" }}
        />
        <Pressable
          style={styles.signupLink}
          onPress={() => router.push("/signup")}
        >
          <AppText color={theme.gray} size={15}>
            Don't have an account?{" "}
            <AppText color={theme.primary} weight="bold">
              Sign Up
            </AppText>
          </AppText>
        </Pressable>
      </View>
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
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 12 },
  title: { marginBottom: 8 },
  subtitle: { marginBottom: 40 },
  inputContainer: { marginBottom: 40 },
  combinedPhoneInput: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 60,
  },
  countryCodeContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 12,
    marginRight: 12,
    borderRightWidth: 1,
    borderRightColor: "#ccc",
    gap: 6,
  },
  flag: { width: 24, height: 18, borderRadius: 3 },
  countryCodeText: { fontSize: 16, fontWeight: "600" },
  phoneInput: { flex: 1, fontSize: 16, fontFamily: "Lufga-Regular" },
  buttonContainer: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    alignItems: "center",
    width: "100%",
  },
  signupLink: { marginTop: 20 },
});

export default LoginScreen;
