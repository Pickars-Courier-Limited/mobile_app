import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Image,
  Platform,
  StatusBar,
  Linking,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Keyboard,
  Animated,
  Easing,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useDispatch } from "react-redux";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ShieldCheck,
  FileText,
  Bell,
  ChevronRight,
  User as UserIcon,
  Pencil,
  Calendar,
  ArrowLeft,
  User,
  Edit3,
  X,
} from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { getUserProfile, updateUserProfile } from "@/api/User/userSlice";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import { getRidesForCustomer } from "@/api/Rides/Rides";

const WEB_BASE_URL = "https://www.pickars.com";

const INK = "#17140F";
const ACCENT = "#ff0000";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const BODY_FONT = "Lufga-Regular";

const DEFAULT_AVATAR = require("../../../assets/images/rider.png");
const PUSH_PREF_KEY = "@push_notifications_enabled";

const RADIUS = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

const capitalize = (name = "") =>
  name ? name.charAt(0).toUpperCase() + name.slice(1).toLowerCase() : "";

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

// ────────────────────────────────────────────────
// Menu row
// ────────────────────────────────────────────────
type MenuItemProps = {
  icon: React.ReactNode;
  label: string;
  description?: string;
  isLast?: boolean;
  onPress?: () => void;
  rightElement?: React.ReactNode;
};

function MenuItem({
  icon,
  label,
  description,
  isLast,
  onPress,
  rightElement,
}: MenuItemProps) {
  const { theme, isDark } = useTheme();
  const borderColor = isDark ? "rgba(255,255,255,0.06)" : "rgba(20,19,15,0.06)";

  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.7 : 1}
      onPress={onPress}
      disabled={!onPress}
      style={[
        styles.menuRow,
        !isLast && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: borderColor,
        },
      ]}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
    >
      <View style={styles.menuIconWrap}>{icon}</View>

      <View style={{ marginLeft: 12, flex: 1 }}>
        <AppText size={15} weight="600" color={theme.text}>
          {label}
        </AppText>
        {!!description && (
          <AppText size={12} color={theme.gray} style={{ marginTop: 2 }}>
            {description}
          </AppText>
        )}
      </View>

      {rightElement ??
        (onPress && <ChevronRight size={18} color={theme.gray} />)}
    </TouchableOpacity>
  );
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  const { theme, isDark } = useTheme();
  const cardBg = isDark ? "rgba(255,255,255,0.05)" : "#FFFFFF";
  const cardBorder = isDark ? "rgba(255,255,255,0.08)" : "rgba(20,19,15,0.07)";
  const sectionLabelColor = isDark
    ? "rgba(255,255,255,0.48)"
    : "rgba(0,0,0,0.45)";

  return (
    <View style={{ marginBottom: 26 }}>
      <AppText
        size={11}
        weight="bold"
        color={sectionLabelColor}
        style={[styles.sectionLabel, styles.monoText]}
      >
        {title}
      </AppText>
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: cardBg, borderColor: cardBorder },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

// Delivery Stats
function DeliveryStatsCard({ stats }: { stats: any }) {
  const { theme, isDark } = useTheme();
  const cardBg = isDark ? "rgba(255,255,255,0.05)" : "#FFFFFF";
  const cardBorder = isDark ? "rgba(255,255,255,0.08)" : "rgba(20,19,15,0.07)";

  return (
    <View style={{ marginBottom: 26 }}>
      <AppText
        size={11}
        weight="bold"
        color={isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)"}
        style={[styles.sectionLabel, styles.monoText]}
      >
        DELIVERY STATS
      </AppText>
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: cardBg, borderColor: cardBorder, padding: 20 },
        ]}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          <View style={{ alignItems: "center", flex: 1 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Calendar size={20} color={ACCENT} />
              <AppText size={13} weight="600" color={theme.gray}>
                THIS MONTH
              </AppText>
            </View>
            <AppText
              size={32}
              weight="bold"
              color={theme.text}
              style={{ marginVertical: 6 }}
            >
              {stats?.monthlyDeliveries || 0}
            </AppText>
            <AppText size={14} color={ACCENT}>
              Deliveries
            </AppText>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                marginTop: 4,
              }}
            >
              <AppText size={20} weight="medium" color={ACCENT}>
                ₦{(stats?.monthlyAmount || 0).toLocaleString()}
              </AppText>
            </View>
          </View>

          <View
            style={{
              width: 1,
              backgroundColor: isDark
                ? "rgba(255,255,255,0.15)"
                : "rgba(0,0,0,0.1)",
            }}
          />

          <View style={{ alignItems: "center", flex: 1 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Calendar size={20} color={ACCENT} />
              <AppText size={13} weight="medium" color={theme.gray}>
                THIS YEAR
              </AppText>
            </View>
            <AppText
              size={32}
              weight="bold"
              color={theme.text}
              style={{ marginVertical: 6 }}
            >
              {stats?.yearlyDeliveries || 0}
            </AppText>
            <AppText size={14} color={ACCENT}>
              Deliveries
            </AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

// Delivery Stats Shimmer
function DeliveryStatsShimmer() {
  const { isDark } = useTheme();
  const ShimmerComp = isDark ? ShimmerDark : Shimmer;

  return (
    <View style={{ marginBottom: 26 }}>
      <AppText
        size={11}
        weight="bold"
        color={isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)"}
        style={[styles.sectionLabel, styles.monoText]}
      >
        DELIVERY STATS
      </AppText>
      <View style={[styles.sectionCard, { padding: 20 }]}>
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          <View style={{ alignItems: "center", flex: 1 }}>
            <ShimmerComp width={100} height={20} />
            <ShimmerComp
              width={80}
              height={48}
              borderRadius={12}
              style={{ marginVertical: 8 }}
            />
            <ShimmerComp width={90} height={18} />
            <ShimmerComp width={110} height={22} style={{ marginTop: 8 }} />
          </View>

          <View
            style={{
              width: 1,
              backgroundColor: isDark
                ? "rgba(255,255,255,0.15)"
                : "rgba(0,0,0,0.1)",
            }}
          />

          <View style={{ alignItems: "center", flex: 1 }}>
            <ShimmerComp width={90} height={20} />
            <ShimmerComp
              width={80}
              height={48}
              borderRadius={12}
              style={{ marginVertical: 8 }}
            />
            <ShimmerComp width={90} height={18} />
          </View>
        </View>
      </View>
    </View>
  );
}

// ────────────────────────────────────────────────
// Edit Profile Modal
// ────────────────────────────────────────────────
function EditProfileModal({
  visible,
  onClose,
  currentFirstName,
  currentLastName,
  onSave,
  loading,
}: {
  visible: boolean;
  onClose: () => void;
  currentFirstName: string;
  currentLastName: string;
  onSave: (firstName: string, lastName: string) => void;
  loading: boolean;
}) {
  const { theme, isDark } = useTheme();
  const [firstName, setFirstName] = useState(currentFirstName);
  const [lastName, setLastName] = useState(currentLastName);

  useEffect(() => {
    if (visible) {
      setFirstName(currentFirstName || "");
      setLastName(currentLastName || "");
    }
  }, [visible, currentFirstName, currentLastName]);

  const canSave = !!firstName.trim() && !!lastName.trim() && !loading;

  const handleSave = () => {
    if (!canSave) return;
    onSave(firstName.trim(), lastName.trim());
  };

  const cardBg = isDark ? "#141416" : "#FFFFFF";
  const inputBg = isDark ? "rgba(255,255,255,0.05)" : "#F7F7F8";
  const inputBorder = isDark ? "rgba(255,255,255,0.1)" : "rgba(20,19,15,0.08)";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: cardBg }]}>
            <View style={styles.modalInkHeader}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Edit3 size={18} color={ACCENT} />
                <AppText
                  size={12}
                  weight="bold"
                  color="#FFFFFF"
                  style={[styles.monoText, { letterSpacing: 1.5 }]}
                >
                  EDIT PROFILE
                </AppText>
              </View>

              <TouchableOpacity
                onPress={onClose}
                disabled={loading}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={[styles.modalPerforationRow, {}]}>
              {Array.from({ length: 20 }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.perfHole,
                    {
                      backgroundColor:
                        cardBg === "#FFFFFF" ? "#F8F8FA" : "#0B0B0D",
                      marginTop: 10,
                    },
                  ]}
                />
              ))}
            </View>

            <View style={{ padding: 22, gap: 20 }}>
              <View>
                <AppText
                  size={11}
                  weight="bold"
                  color={isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)"}
                  style={[
                    styles.monoText,
                    { letterSpacing: 1.2, marginBottom: 8 },
                  ]}
                >
                  FIRST NAME
                </AppText>
                <View
                  style={[
                    styles.inputContainer,
                    { backgroundColor: inputBg, borderColor: inputBorder },
                  ]}
                >
                  <User size={18} color={ACCENT} style={{ marginRight: 10 }} />
                  <TextInput
                    value={firstName}
                    onChangeText={setFirstName}
                    style={[
                      styles.input,
                      { color: theme.text, fontFamily: BODY_FONT },
                    ]}
                    placeholder="Enter first name"
                    placeholderTextColor={theme.gray}
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>
              </View>

              <View>
                <AppText
                  size={11}
                  weight="bold"
                  color={isDark ? "rgba(255,255,255,0.48)" : "rgba(0,0,0,0.45)"}
                  style={[
                    styles.monoText,
                    { letterSpacing: 1.2, marginBottom: 8 },
                  ]}
                >
                  LAST NAME
                </AppText>
                <View
                  style={[
                    styles.inputContainer,
                    { backgroundColor: inputBg, borderColor: inputBorder },
                  ]}
                >
                  <User size={18} color={ACCENT} style={{ marginRight: 10 }} />
                  <TextInput
                    value={lastName}
                    onChangeText={setLastName}
                    style={[
                      styles.input,
                      { color: theme.text, fontFamily: BODY_FONT },
                    ]}
                    placeholder="Enter last name"
                    placeholderTextColor={theme.gray}
                    autoCapitalize="words"
                    returnKeyType="done"
                    onSubmitEditing={handleSave}
                  />
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 12, marginTop: 6 }}>
                <TouchableOpacity
                  onPress={onClose}
                  disabled={loading}
                  style={[
                    styles.cancelButton,
                    {
                      borderColor: isDark
                        ? "rgba(255,255,255,0.16)"
                        : "rgba(20,19,15,0.14)",
                      backgroundColor: isDark
                        ? "rgba(255,255,255,0.04)"
                        : "rgba(20,19,15,0.03)",
                    },
                  ]}
                >
                  <AppText
                    size={15}
                    weight="600"
                    color={theme.text}
                    style={{ fontFamily: BODY_FONT }}
                  >
                    Cancel
                  </AppText>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleSave}
                  disabled={!canSave}
                  style={[
                    styles.saveButton,
                    { flex: 1, opacity: canSave ? 1 : 0.5 },
                  ]}
                >
                  <AppText
                    size={15}
                    weight="600"
                    color="#FFFFFF"
                    style={{ fontFamily: BODY_FONT }}
                  >
                    {loading ? "Saving..." : "Save Changes"}
                  </AppText>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ────────────────────────────────────────────────
// Main Profile Page
// ────────────────────────────────────────────────
export default function ProfilePage() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();

  const [profile, setProfile] = useState<any>(null);
  const [deliveryStats, setDeliveryStats] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingStats, setLoadingStats] = useState(true);

  const [showEditModal, setShowEditModal] = useState(false);
  const [updatingProfile, setUpdatingProfile] = useState(false);

  const [pushEnabled, setPushEnabled] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);

  const [showDisableNotifPrompt, setShowDisableNotifPrompt] = useState(false);
  const [showBlockedNotifPrompt, setShowBlockedNotifPrompt] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoadingProfile(true);
      setLoadingStats(true);
      try {
        const profileRes = await dispatch(getUserProfile() as any).unwrap();
        setProfile(profileRes);

        const ridesRes = await dispatch(getRidesForCustomer() as any).unwrap();
        const ridesData = ridesRes?.rides || ridesRes || [];

        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        let monthlyDeliveries = 0;
        let monthlyAmount = 0;
        let yearlyDeliveries = 0;

        ridesData.forEach((ride: any) => {
          const rideDate = new Date(ride.createdAt);
          if (rideDate.getFullYear() === currentYear) {
            yearlyDeliveries++;
            if (rideDate.getMonth() === currentMonth) {
              monthlyDeliveries++;
              monthlyAmount += ride.totalPrice || 0;
            }
          }
        });

        setDeliveryStats({
          monthlyDeliveries,
          monthlyAmount,
          yearlyDeliveries,
        });
      } catch (error) {
        console.error("Failed to fetch data:", error);
      } finally {
        setLoadingProfile(false);
        setLoadingStats(false);
      }
    };

    fetchData();
  }, [dispatch]);

  useEffect(() => {
    const loadNotifState = async () => {
      const { status } = await Notifications.getPermissionsAsync();
      const savedPref = await AsyncStorage.getItem(PUSH_PREF_KEY);
      const osGranted = status === "granted";
      const devicePref = savedPref === null ? osGranted : savedPref === "true";
      setPushEnabled(osGranted && devicePref);
    };
    loadNotifState();
  }, []);

  const enablePush = useCallback(async () => {
    setNotifBusy(true);
    try {
      const { status: existingStatus } =
        await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== "granted") {
        setShowBlockedNotifPrompt(true);
        setPushEnabled(false);
        return;
      }
      await AsyncStorage.setItem(PUSH_PREF_KEY, "true");
      setPushEnabled(true);
    } finally {
      setNotifBusy(false);
    }
  }, []);

  const disablePush = useCallback(async () => {
    setNotifBusy(true);
    try {
      await AsyncStorage.setItem(PUSH_PREF_KEY, "false");
      setPushEnabled(false);
    } finally {
      setNotifBusy(false);
      setShowDisableNotifPrompt(false);
    }
  }, []);

  const onTogglePush = (next: boolean) => {
    if (notifBusy) return;
    next ? enablePush() : setShowDisableNotifPrompt(true);
  };

  const handleEditProfile = async (firstName: string, lastName: string) => {
    setUpdatingProfile(true);
    try {
      await dispatch(
        updateUserProfile({ firstName, lastName }) as any
      ).unwrap();
      const updatedProfile = await dispatch(getUserProfile() as any).unwrap();
      setProfile(updatedProfile);
      setShowEditModal(false);
      Keyboard.dismiss();
    } catch (error) {
      console.error("Update failed:", error);
    } finally {
      setUpdatingProfile(false);
    }
  };

  const goBack = () => router.back();

  const displayName =
    capitalize(profile?.firstName) ||
    capitalize(profile?.lastName) ||
    "Your Profile";
  const displayEmail = profile?.email || "";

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

      <View
        style={[
          styles.header,
          { paddingTop: insets.top + 16, paddingBottom: 26 },
        ]}
      >
        <TouchableOpacity
          onPress={goBack}
          style={[styles.backButton, { top: insets.top + 4 }]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={26} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.identityRow}>
          <View style={styles.avatarRing}>
            {loadingProfile ? (
              <Shimmer
                width={64}
                height={64}
                borderRadius={32}
                style={{ backgroundColor: "#ffffff12" }}
              />
              
            ) : (
              <>
                <Image
                  source={
                    profile?.avatarUrl
                      ? { uri: profile.avatarUrl }
                      : DEFAULT_AVATAR
                  }
                  style={styles.avatarImg}
                />
                <TouchableOpacity
                  style={styles.editBadge}
                  onPress={() => setShowEditModal(true)}
                >
                  <Pencil size={12} color="#fff" />
                </TouchableOpacity>
              </>
            )}
          </View>

          <View style={{ marginLeft: 14, flex: 1 }}>
            {loadingProfile ? (
              <>
                <Shimmer
                  width={180}
                  height={26}
                  borderRadius={6}
                  style={{ backgroundColor: "#ffffff12" }}
                />
                <Shimmer
                  width={140}
                  height={16}
                  borderRadius={4}
                  style={{ marginTop: 8, backgroundColor: "#ffffff12" }}
                />
              </>
            ) : (
              <>
                <AppText size={19} weight="bold" color="#FFFFFF">
                  {displayName}
                </AppText>
                {!!displayEmail && (
                  <AppText
                    size={12.5}
                    color="rgba(255,255,255,0.6)"
                    style={styles.monoText}
                  >
                    {displayEmail}
                  </AppText>
                )}
              </>
            )}
          </View>
        </View>
      </View>

      <View style={styles.perforationRow}>
        {Array.from({ length: 16 }).map((_, i) => (
          <View
            key={i}
            style={[
              styles.perfHole,
              {
                marginTop: 11,
              },
            ]}
          />
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.body}>
          <SectionCard title="ACCOUNT">
            {loadingProfile ? (
              <>
                <View style={styles.menuRow}>
                  <Shimmer width={34} height={34} borderRadius={8} />
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Shimmer width={140} height={18} />
                    <Shimmer width={100} height={14} style={{ marginTop: 4 }} />
                  </View>
                </View>
                <View style={styles.menuRow}>
                  <Shimmer width={34} height={34} borderRadius={8} />
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Shimmer width={160} height={18} />
                    <Shimmer width={110} height={14} style={{ marginTop: 4 }} />
                  </View>
                </View>
              </>
            ) : (
              <>
                <MenuItem
                  icon={<UserIcon size={18} color="#555" />}
                  label="Edit Profile"
                  description="Change your name"
                  onPress={() => setShowEditModal(true)}
                />
                <MenuItem
                  icon={<Bell size={18} color="#555" />}
                  label="Push Notifications"
                  description={
                    pushEnabled ? "On for this device" : "Off for this device"
                  }
                  isLast
                  rightElement={
                    <Switch
                      value={pushEnabled}
                      onValueChange={onTogglePush}
                      disabled={notifBusy}
                      trackColor={{ false: "#D1D1D6", true: ACCENT }}
                      thumbColor="#fff"
                    />
                  }
                />
              </>
            )}
          </SectionCard>

          {loadingStats ? (
            <DeliveryStatsShimmer />
          ) : (
            <DeliveryStatsCard stats={deliveryStats} />
          )}

          <SectionCard title="SUPPORT">
            <MenuItem
              icon={<ShieldCheck size={18} color="#555" />}
              label="Privacy Policy"
              onPress={() =>
                Linking.openURL(`${WEB_BASE_URL}/app/privacy-policy`)
              }
            />
            <MenuItem
              icon={<FileText size={18} color="#555" />}
              label="Terms of Service"
              onPress={() =>
                Linking.openURL(`${WEB_BASE_URL}/app/terms-of-use`)
              }
            />
            <MenuItem
              icon={<FileText size={18} color="#555" />}
              label="FAQs"
              onPress={() =>
                Linking.openURL("https://www.pickars.com/app/faqs")
              }
            />
            <MenuItem
              icon={<FileText size={18} color="#555" />}
              label="Help Center"
              isLast
              onPress={() =>
                Linking.openURL("https://www.pickars.com/app/help-center")
              }
            />
          </SectionCard>
        </View>
      </ScrollView>

      <EditProfileModal
        visible={showEditModal}
        onClose={() => setShowEditModal(false)}
        currentFirstName={profile?.firstName || ""}
        currentLastName={profile?.lastName || ""}
        onSave={handleEditProfile}
        loading={updatingProfile}
      />

      <BottomPrompt
        visible={showDisableNotifPrompt}
        onRequestClose={() => setShowDisableNotifPrompt(false)}
        eyebrow="THIS DEVICE ONLY"
        title="Turn off notifications?"
        message="You won't get delivery updates..."
        confirmLabel="Turn off"
        cancelLabel="Keep on"
        danger
        onConfirm={disablePush}
      />
      <BottomPrompt
        visible={showBlockedNotifPrompt}
        onRequestClose={() => setShowBlockedNotifPrompt(false)}
        eyebrow="PERMISSION NEEDED"
        title="Notifications blocked"
        message="Enable in device Settings."
        confirmLabel="Open Settings"
        cancelLabel="Not now"
        onConfirm={() => {
          setShowBlockedNotifPrompt(false);
          Linking.openSettings();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { backgroundColor: INK, paddingHorizontal: 20, position: "relative" },
  backButton: {
    position: "absolute",
    left: 16,
    padding: 8,
    zIndex: 10,
  },
  identityRow: { flexDirection: "row", alignItems: "center", marginTop: 32 },
  avatarRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    borderColor: ACCENT,
    padding: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImg: { width: "100%", height: "100%", borderRadius: 28 },
  editBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: INK,
  },
  perforationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    height: 14,
    marginTop: 0,
    backgroundColor: INK,
  },
  perfHole: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#0B0B0D",
  },
  monoText: { fontFamily: MONO },
  body: { paddingHorizontal: 18, paddingTop: 28, paddingBottom: 60 },

  sectionLabel: { letterSpacing: 1.5, marginBottom: 10, paddingHorizontal: 4 },
  sectionCard: { borderRadius: RADIUS.lg, borderWidth: 0, overflow: "hidden" },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(120,120,128,0.12)",
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
    paddingBottom: 24,
  },
  modalInkHeader: {
    backgroundColor: INK,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalPerforationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    height: 14,
    marginTop: -7,
    backgroundColor: INK,
  },

  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    borderWidth: 1.5,
  },
  input: {
    flex: 1,
    paddingVertical: 15,
    fontSize: 16,
  },
  cancelButton: {
    paddingVertical: 16,
    paddingHorizontal: 22,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButton: {
    paddingVertical: 16,
    borderRadius: RADIUS.pill,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
  },
});
