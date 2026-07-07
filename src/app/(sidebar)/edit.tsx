import React, { useState, useEffect } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Platform,
  StatusBar,
  ActivityIndicator,
  Animated,
  Easing,
} from "react-native";
import { useRouter } from "expo-router";
import { useDispatch } from "react-redux";
import { ChevronLeft } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { updateUserProfile } from "@/api/User/userSlice";
import { BottomPrompt } from "@/components/modals/BottomPrompt";

const INK = "#17140F";
const ACCENT = "#ff0000";
const RADIUS = { lg: 16 };

const STATUS_BAR_HEIGHT =
  Platform.OS === "android" ? StatusBar.currentHeight || 24 : 44;

// ────────────────────────────────────────────────
// SHIMMER LOADER
// ────────────────────────────────────────────────
const Shimmer = ({
  width = "100%",
  height = 20,
  borderRadius = 8,
  style,
}: any) => {
  const shimmerAnimated = new Animated.Value(0);

  React.useEffect(() => {
    const shimmer = Animated.loop(
      Animated.timing(shimmerAnimated, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    shimmer.start();
    return () => shimmer.stop();
  }, []);

  const translateX = shimmerAnimated.interpolate({
    inputRange: [0, 1],
    outputRange: [-300, 300],
  });

  return (
    <View
      style={[
        {
          width,
          height,
          backgroundColor: "#e0e0e0",
          borderRadius,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          ...StyleSheet.absoluteFillObject,
          transform: [{ translateX }],
        }}
      >
        <View
          style={{
            ...StyleSheet.absoluteFillObject,
            backgroundColor: "rgba(255,255,255,0.6)",
            transform: [{ skewX: "-20deg" }],
          }}
        />
      </Animated.View>
    </View>
  );
};

const ShimmerDark = ({
  width = "100%",
  height = 20,
  borderRadius = 8,
  style,
}: any) => {
  const shimmerAnimated = new Animated.Value(0);

  React.useEffect(() => {
    const shimmer = Animated.loop(
      Animated.timing(shimmerAnimated, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    shimmer.start();
    return () => shimmer.stop();
  }, []);

  const translateX = shimmerAnimated.interpolate({
    inputRange: [0, 1],
    outputRange: [-300, 300],
  });

  return (
    <View
      style={[
        {
          width,
          height,
          backgroundColor: "#2a2a2a",
          borderRadius,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          ...StyleSheet.absoluteFillObject,
          transform: [{ translateX }],
        }}
      >
        <View
          style={{
            ...StyleSheet.absoluteFillObject,
            backgroundColor: "rgba(255,255,255,0.08)",
            transform: [{ skewX: "-20deg" }],
          }}
        />
      </Animated.View>
    </View>
  );
};

type FieldErrors = {
  firstName?: string;
  lastName?: string;
};

export default function EditProfile() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const dispatch = useDispatch();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [isFormReady, setIsFormReady] = useState(false); // For shimmer on initial load

  const [isSuccessModalVisible, setIsSuccessModalVisible] = useState(false);
  const [isErrorModalVisible, setIsErrorModalVisible] = useState(false);

  // Simulate loading initial data (you can replace with real fetch if needed)
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsFormReady(true);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  const validate = () => {
    const nextErrors: FieldErrors = {};
    if (!firstName.trim()) nextErrors.firstName = "First name is required";
    if (!lastName.trim()) nextErrors.lastName = "Last name is required";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);

    try {
      const userData = { firstName, lastName };
      await dispatch(updateUserProfile(userData) as any).unwrap();
      setIsSuccessModalVisible(true);
    } catch (error) {
      setIsErrorModalVisible(true);
    } finally {
      setLoading(false);
    }
  };

  const inputBg = isDark ? "rgba(255,255,255,0.06)" : "#FFFFFF";
  const inputBorder = isDark ? "rgba(255,255,255,0.1)" : "rgba(20,19,15,0.1)";
  const labelColor = isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.45)";
  const ShimmerComp = isDark ? ShimmerDark : Shimmer;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: isDark ? "#0B0B0D" : "#F8F8FA" },
      ]}
    >
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />

      <View style={[styles.header, { paddingTop: STATUS_BAR_HEIGHT + 14 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ChevronLeft size={22} color="#fff" />
        </TouchableOpacity>
        <AppText size={18} weight="bold" color="#fff">
          Edit Profile
        </AppText>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.field}>
          <AppText
            size={12}
            weight="bold"
            color={labelColor}
            style={styles.fieldLabel}
          >
            FIRST NAME
          </AppText>
          {isFormReady ? (
            <TextInput
              value={firstName}
              onChangeText={(text) => {
                setFirstName(text);
                if (errors.firstName)
                  setErrors((e) => ({ ...e, firstName: undefined }));
              }}
              placeholder="Enter your first name"
              placeholderTextColor={theme.gray}
              style={[
                styles.input,
                {
                  backgroundColor: inputBg,
                  borderColor: errors.firstName ? ACCENT : inputBorder,
                  color: theme.text,
                },
              ]}
            />
          ) : (
            <ShimmerComp width="100%" height={52} borderRadius={RADIUS.lg} />
          )}
          {!!errors.firstName && (
            <AppText size={12} color={ACCENT} style={{ marginTop: 6 }}>
              {errors.firstName}
            </AppText>
          )}
        </View>

        <View style={styles.field}>
          <AppText
            size={12}
            weight="bold"
            color={labelColor}
            style={styles.fieldLabel}
          >
            LAST NAME
          </AppText>
          {isFormReady ? (
            <TextInput
              value={lastName}
              onChangeText={(text) => {
                setLastName(text);
                if (errors.lastName)
                  setErrors((e) => ({ ...e, lastName: undefined }));
              }}
              placeholder="Enter your last name"
              placeholderTextColor={theme.gray}
              style={[
                styles.input,
                {
                  backgroundColor: inputBg,
                  borderColor: errors.lastName ? ACCENT : inputBorder,
                  color: theme.text,
                },
              ]}
            />
          ) : (
            <ShimmerComp width="100%" height={52} borderRadius={RADIUS.lg} />
          )}
          {!!errors.lastName && (
            <AppText size={12} color={ACCENT} style={{ marginTop: 6 }}>
              {errors.lastName}
            </AppText>
          )}
        </View>

        <TouchableOpacity
          style={[styles.saveButton, loading && { opacity: 0.7 }]}
          onPress={handleSubmit}
          activeOpacity={0.9}
          disabled={loading || !isFormReady}
          accessibilityRole="button"
          accessibilityLabel="Save changes"
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <AppText size={16} weight="bold" color="#fff">
              Save Changes
            </AppText>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* Success Modal */}
      <BottomPrompt
        visible={isSuccessModalVisible}
        onRequestClose={() => setIsSuccessModalVisible(false)}
        eyebrow="SAVED"
        title="Profile updated"
        message="Your changes have been saved successfully."
        confirmLabel="Done"
        hideCancel
        onConfirm={() => {
          setIsSuccessModalVisible(false);
          router.back();
        }}
      />

      {/* Error Modal */}
      <BottomPrompt
        visible={isErrorModalVisible}
        onRequestClose={() => setIsErrorModalVisible(false)}
        eyebrow="SOMETHING WENT WRONG"
        title="Couldn't save changes"
        message="Please check your connection and try again."
        confirmLabel="Try again"
        cancelLabel="Dismiss"
        danger
        onConfirm={() => {
          setIsErrorModalVisible(false);
          handleSubmit();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    backgroundColor: INK,
    paddingHorizontal: 16,
    paddingBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 48,
  },
  field: {
    marginBottom: 20,
  },
  fieldLabel: {
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  input: {
    height: 52,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 15,
  },
  saveButton: {
    height: 56,
    borderRadius: 32,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
});
