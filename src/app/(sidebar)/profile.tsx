import { FadeInUp } from "@/theme/animations";
import { GlassBackButton } from "@/components/ui/GlassBackButton";
import { tbg, tc, themedSheet } from "@/theme/themedSheet";
import Svg, { Circle } from "react-native-svg";
import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Pressable,
  Switch,
  Platform,
  StatusBar,
  Linking,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Keyboard,
  Animated,
  Easing,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { BlurView } from "expo-blur";
import {
  ShieldCheck,
  FileText,
  Bell,
  BellOff,
  ChevronRight,
  User as UserIcon,
  ArrowLeft,
  User,
  Edit3,
  X,
  Camera,
  Mail,
  Phone,
  Wallet,
  Settings as SettingsIcon,
  Trash2,
  MapPin,
} from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import {
  getUserProfile,
  selectUserProfile,
  updateUserProfile,
} from "@/store/slices/user";
import { useApplyProfile } from "@/hooks/profile/useApplyProfile";
import { pickImage } from "@/services/media/pickImage";
import { accountApi } from "@/services/api/rewards.api";
import { useToast } from "@/contexts/ToastContext";
import { WEB_BASE_URL } from "@/config/env";

const ACCENT = "#FF0000";
const BODY_FONT = "Lufga-Regular";
const DEFAULT_AVATAR = require("../../../assets/images/rider.png");
const PUSH_PREF_KEY = "@push_notifications_enabled";
const PROFILE_CACHE_KEY = "@pickars_profile_cache";

const RADIUS = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 };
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
      }),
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
          backgroundColor: tbg("#e0e0e0"),
          borderRadius,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          ...StyleSheet.absoluteFill,
          transform: [{ translateX }],
        }}
      >
        <View
          style={{
            ...StyleSheet.absoluteFill,
            backgroundColor: tbg("rgba(255,255,255,0.6)"),
            transform: [{ skewX: "-20deg" }],
          }}
        />
      </Animated.View>
    </View>
  );
};

// ────────────────────────────────────────────────
// Reusable Bottom Alert Modal
// ────────────────────────────────────────────────
function ConfirmBottomModal({
  visible,
  onClose,
  icon,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  danger = false,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  icon: React.ReactNode;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const sheetBg = isDark ? "#141416" : "#FFFFFF";
  const cancelBg = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <BlurView
          intensity={35}
          tint={isDark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.modalContent,
            {
              backgroundColor: tbg(sheetBg, "sheetBg"),
              paddingBottom: Math.max(insets.bottom + 16, 28),
            },
          ]}
        >
          <View style={styles.sheetHandleWrap}>
            <View
              style={[
                styles.sheetHandle,
                {
                  backgroundColor: isDark
                    ? "rgba(255,255,255,0.18)"
                    : "rgba(0,0,0,0.15)",
                },
              ]}
            />
          </View>

          <ScrollView style={styles.sheetBody} contentContainerStyle={styles.alertBody} bounces={false} showsVerticalScrollIndicator={false}>
            <View
              style={[
                styles.alertIconWrap,
                {
                  backgroundColor: danger
                    ? "rgba(255,0,0,0.1)"
                    : isDark
                      ? "rgba(255,255,255,0.08)"
                      : "rgba(0,0,0,0.05)",
                },
              ]}
            >
              {icon}
            </View>

            <AppText
              size={19}
              weight="bold"
              color={theme.text}
              style={{ textAlign: "center", marginTop: 14 }}
            >
              {title}
            </AppText>

            <AppText
              size={14}
              color={theme.gray}
              style={{
                textAlign: "center",
                marginTop: 8,
                lineHeight: 20,
                paddingHorizontal: 8,
              }}
            >
              {message}
            </AppText>

            <View
              style={{
                flexDirection: "row",
                gap: 12,
                marginTop: 24,
                width: "100%",
              }}
            >
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [
                  styles.cancelButton,
                  {
                    flex: 1,
                    backgroundColor: tbg(cancelBg, "cancelBg"),
                  },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <AppText size={15} weight="medium" color={theme.text}>
                  {cancelLabel}
                </AppText>
              </Pressable>

              <Pressable
                onPress={onConfirm}
                style={({ pressed }) => [
                  styles.saveButton,
                  {
                    flex: 1,
                    backgroundColor: danger ? ACCENT : theme.primary,
                  },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <AppText size={15} weight="medium" color={tc("#FFFFFF")}>
                  {confirmLabel}
                </AppText>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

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
  onPress,
  rightElement,
}: MenuItemProps) {
  const { theme, isDark } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.menuRow,
        pressed && onPress && { opacity: 0.7 },
      ]}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
    >
      <View
        style={[
          styles.menuIconWrap,
          {
            backgroundColor: isDark
              ? "rgba(255,255,255,0.06)"
              : "rgba(0,0,0,0.04)",
          },
        ]}
      >
        {icon}
      </View>
      <View style={{ marginLeft: 14, flex: 1 }}>
        <AppText size={15} weight="medium" color={theme.text}>
          {label}
        </AppText>
        {!!description && (
          <AppText size={12.5} color={theme.gray} style={{ marginTop: 2 }}>
            {description}
          </AppText>
        )}
      </View>
      {rightElement ??
        (onPress && <ChevronRight size={18} color={theme.gray} />)}
    </Pressable>
  );
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  const { isDark } = useTheme();
  const cardBg = isDark ? "#141416" : "#FFFFFF";
  const sectionLabelColor = isDark
    ? "rgba(255,255,255,0.5)"
    : "rgba(0,0,0,0.45)";

  return (
    <FadeInUp style={{ marginBottom: 22 }}>
      <AppText
        size={11}
        weight="bold"
        color={tc(sectionLabelColor)}
        style={styles.sectionLabel}
      >
        {title}
      </AppText>
      <View
        style={[styles.sectionCard, { backgroundColor: tbg(cardBg, "cardBg") }]}
      >
        {children}
      </View>
    </FadeInUp>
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
  const insets = useSafeAreaInsets();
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

  const sheetBg = isDark ? "#141416" : "#FFFFFF";
  const inputBg = isDark ? "rgba(255,255,255,0.06)" : "#F4F4F6";
  const cancelBg = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";
  const labelColor = isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.5)";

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
          <BlurView
            intensity={35}
            tint={isDark ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => !loading && onClose()}
          />
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: tbg(sheetBg, "sheetBg"),
                paddingBottom: Math.max(insets.bottom + 16, 28),
              },
            ]}
          >
            <View style={styles.sheetHandleWrap}>
              <View
                style={[
                  styles.sheetHandle,
                  {
                    backgroundColor: isDark
                      ? "rgba(255,255,255,0.18)"
                      : "rgba(0,0,0,0.15)",
                  },
                ]}
              />
            </View>

            <View style={styles.modalHeader}>
              <AppText size={18} weight="bold" color={theme.text}>
                Edit Profile
              </AppText>
              <Pressable
                onPress={onClose}
                disabled={loading}
                style={[
                  styles.modalCloseBtn,
                  {
                    backgroundColor: isDark
                      ? "rgba(255,255,255,0.08)"
                      : "rgba(0,0,0,0.06)",
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={16} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.sheetBody}
              contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 12, gap: 18 }}
              keyboardShouldPersistTaps="handled"
              bounces={false}
              showsVerticalScrollIndicator={false}
            >
              <View>
                <AppText
                  size={12}
                  weight="medium"
                  color={tc(labelColor)}
                  style={{ marginBottom: 8 }}
                >
                  First Name
                </AppText>
                <View
                  style={[
                    styles.inputContainer,
                    { backgroundColor: theme.background },
                  ]}
                >
                  <User
                    size={17}
                    color={theme.gray}
                    style={{ marginRight: 10 }}
                  />
                  <TextInput
                    value={firstName}
                    onChangeText={setFirstName}
                    style={[
                      styles.input,
                      {
                        borderWidth: 1,
                        borderColor: theme.inputBorder,
                        color: theme.text,
                        fontFamily: BODY_FONT,
                        letterSpacing: 0,
                      },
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
                  size={12}
                  weight="medium"
                  color={tc(labelColor)}
                  style={{ marginBottom: 8 }}
                >
                  Last Name
                </AppText>
                <View
                  style={[
                    styles.inputContainer,
                    { backgroundColor: theme.background },
                  ]}
                >
                  <User
                    size={17}
                    color={theme.gray}
                    style={{ marginRight: 10 }}
                  />
                  <TextInput
                    value={lastName}
                    onChangeText={setLastName}
                    style={[
                      styles.input,
                      {
                        borderWidth: 1,
                        borderColor: theme.inputBorder,
                        color: theme.text,
                        fontFamily: BODY_FONT,
                        letterSpacing: 0,
                      },
                    ]}
                    placeholder="Enter last name"
                    placeholderTextColor={theme.gray}
                    autoCapitalize="words"
                    returnKeyType="done"
                    onSubmitEditing={handleSave}
                  />
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
                <Pressable
                  onPress={onClose}
                  disabled={loading}
                  style={[
                    styles.cancelButton,
                    { backgroundColor: tbg(cancelBg, "cancelBg") },
                  ]}
                >
                  <AppText
                    size={15}
                    weight="medium"
                    color={theme.text}
                    style={{ fontFamily: BODY_FONT }}
                  >
                    Cancel
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={handleSave}
                  disabled={!canSave}
                  style={[
                    styles.saveButton,
                    { flex: 1, opacity: canSave ? 1 : 0.5 },
                  ]}
                >
                  <AppText
                    size={15}
                    weight="medium"
                    color={tc("#FFFFFF")}
                    style={{ fontFamily: BODY_FONT }}
                  >
                    {loading ? "Saving..." : "Save Changes"}
                  </AppText>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ────────────────────────────────────────────────
// Main Profile Page
// ────────────────────────────────────────────────
/** Thin ring that fills as the photo uploads, with the % in the middle. */
function UploadRing({ progress }: { progress: number }) {
  const size = 96;
  const stroke = 3;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0.02, Math.min(1, progress || 0));
  return (
    <View style={{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.25)" strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#FFFFFF"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - p)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <AppText size={13} weight="bold" color={"#FFFFFF"}>
        {progress >= 1 ? "Saving" : `${Math.round(p * 100)}%`}
      </AppText>
    </View>
  );
}

export default function ProfilePage() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [showRemovePhoto, setShowRemovePhoto] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [updatingProfile, setUpdatingProfile] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [showDisableNotifPrompt, setShowDisableNotifPrompt] = useState(false);
  const [showBlockedNotifPrompt, setShowBlockedNotifPrompt] = useState(false);

  useEffect(() => {
    const loadCachedData = async () => {
      try {
        const cachedProfile = await AsyncStorage.getItem(PROFILE_CACHE_KEY);
        if (cachedProfile) {
          setProfile(JSON.parse(cachedProfile));
          setLoadingProfile(false);
        }
      } catch (e) {
        console.error("Failed to load cache:", e);
      }
    };

    const fetchData = async () => {
      try {
        const profileRes = await dispatch(getUserProfile() as any).unwrap();
        setProfile(profileRes);
        await AsyncStorage.setItem(
          PROFILE_CACHE_KEY,
          JSON.stringify(profileRes),
        );
      } catch (error) {
        console.error("Failed to fetch data silently:", error);
      } finally {
        setLoadingProfile(false);
      }
    };

    loadCachedData().then(() => {
      fetchData();
    });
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
        updateUserProfile({ firstName, lastName }) as any,
      ).unwrap();
      const updatedProfile = await dispatch(getUserProfile() as any).unwrap();
      setProfile(updatedProfile);
      await AsyncStorage.setItem(
        PROFILE_CACHE_KEY,
        JSON.stringify(updatedProfile),
      );
      setShowEditModal(false);
      Keyboard.dismiss();
    } catch (error) {
      console.error("Update failed:", error);
    } finally {
      setUpdatingProfile(false);
    }
  };

  const goBack = () => router.back();
  const toast = useToast();
  const applyProfile = useApplyProfile();
  const reduxProfile = useAppSelector(selectUserProfile);

  useEffect(() => {
    if (reduxProfile)
      setProfile((p: any) => ({ ...(p || {}), ...reduxProfile }));
  }, [reduxProfile]);

  const changeAvatar = async () => {
    if (avatarBusy) return;
    const img = await pickImage({
      title: "Profile photo",
      message: "Choose a clear photo of your face.",
      square: true,
    });
    if (!img) return;
    const previous = profile?.imageUrl;
    setProfile((p: any) => ({ ...p, imageUrl: img.uri }));
    setAvatarBusy(true);
    setAvatarProgress(0);
    try {
      const url = await accountApi.uploadAvatar(img, setAvatarProgress);
      setProfile((p: any) => ({ ...p, imageUrl: url }));
      await applyProfile({ imageUrl: url });
      toast.addToast("Your new photo is live.", "success", "Photo updated");
    } catch (e: any) {
      setProfile((p: any) => ({ ...p, imageUrl: previous }));
      toast.addToast(
        e?.message || "Couldn't upload your photo.",
        "error",
        "Upload failed",
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    setShowRemovePhoto(false);
    if (avatarBusy || !profile?.imageUrl) return;
    const previous = profile.imageUrl;
    setProfile((p: any) => ({ ...p, imageUrl: null }));
    setAvatarBusy(true);
    try {
      await accountApi.removeAvatar();
      await applyProfile({ imageUrl: null });
      toast.addToast("Your profile photo was removed.", "success", "Photo removed");
    } catch (e: any) {
      setProfile((p: any) => ({ ...p, imageUrl: previous }));
      toast.addToast(
        e?.response?.data?.message || e?.message || "Couldn't remove your photo.",
        "error",
        "Remove failed",
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const fullName = [
    capitalize(profile?.firstName),
    capitalize(profile?.lastName),
  ]
    .filter(Boolean)
    .join(" ");
  const displayName = fullName || "Your Profile";
  const displayEmail = profile?.email || "";
  const walletBalance = Number(profile?.walletBalance || 0).toLocaleString();

  const surfaceBg = isDark ? "#141416" : "#FFFFFF";

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
      />

      {/* Top Navigation Bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <GlassBackButton style={styles.iconButton} onPress={goBack} />

        <AppText size={16} weight="bold" color={theme.text}>
          Profile
        </AppText>

        <Pressable
          onPress={() => setShowEditModal(true)}
          style={[
            styles.iconButton,
            {
              backgroundColor: isDark
                ? "rgba(255,255,255,0.06)"
                : "rgba(0,0,0,0.05)",
            },
          ]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
        >
          <Edit3 size={18} color={theme.text} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 40 },
        ]}
      >
        {/* Centered Profile Hero */}
        <View style={styles.heroSection}>
          <View style={styles.avatarRing}>
            {loadingProfile && !profile ? (
              <Shimmer width={88} height={88} borderRadius={44} />
            ) : (
              <>
                <Pressable
                  onPress={changeAvatar}
                  style={{ width: "100%", height: "100%" }}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                >
                  <Image
                    source={
                      profile?.imageUrl
                        ? { uri: profile.imageUrl }
                        : DEFAULT_AVATAR
                    }
                    style={styles.avatarImg}
                    cachePolicy="memory-disk"
                    transition={200}
                  />
                  {avatarBusy && (
                    <View style={styles.avatarBusy}>
                      <UploadRing progress={avatarProgress} />
                    </View>
                  )}
                </Pressable>
                <Pressable
                  style={styles.editBadge}
                  onPress={changeAvatar}
                  hitSlop={8}
                  accessibilityLabel="Change profile photo"
                >
                  <Camera size={13} color={tc("#FFFFFF")} />
                </Pressable>
              </>
            )}
          </View>

          {!!profile?.imageUrl && !avatarBusy && (
            <Pressable
              onPress={() => setShowRemovePhoto(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Remove profile photo"
              style={[
                styles.removePhotoPill,
                { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)" },
              ]}
            >
              <Trash2 size={12} color={theme.textSecondary} />
              <AppText size={12} weight="medium" color={theme.textSecondary}>
                Remove photo
              </AppText>
            </Pressable>
          )}

          {loadingProfile && !profile ? (
            <View style={{ alignItems: "center", marginTop: 14, gap: 8 }}>
              <Shimmer width={160} height={22} borderRadius={6} />
              <Shimmer width={190} height={14} borderRadius={4} />
            </View>
          ) : (
            <View style={{ alignItems: "center", marginTop: 14 }}>
              <AppText size={21} weight="bold" color={theme.text}>
                {displayName}
              </AppText>
              {!!displayEmail && (
                <AppText
                  size={13.5}
                  color={theme.gray}
                  style={{ marginTop: 3 }}
                >
                  {displayEmail}
                </AppText>
              )}
            </View>
          )}
        </View>

        {/* Highlighted Wallet Card */}
        {!(loadingProfile && !profile) && (
          <Pressable
            onPress={() => router.push("/(sidebar)/wallet")}
            style={({ pressed }) => [
              styles.walletBanner,
              { backgroundColor: tbg(surfaceBg, "surfaceBg") },
              pressed && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Pickars Coins"
          >
            <View style={styles.walletIconWrap}>
              <Wallet size={20} color={tc(ACCENT)} />
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <AppText size={12} color={theme.gray}>
                Pickars Coins
              </AppText>
              <AppText
                size={18}
                weight="bold"
                color={theme.text}
                style={{ marginTop: 1 }}
              >
                ₦{walletBalance}
              </AppText>
              <AppText size={11.5} color={theme.gray} style={{ marginTop: 2 }}>
                ₦100 back per delivery
              </AppText>
            </View>
            <ChevronRight size={18} color={theme.gray} />
          </Pressable>
        )}

        {/* Account Section */}
        <SectionCard title="ACCOUNT">
          {loadingProfile && !profile ? (
            <>
              <View style={styles.menuRow}>
                <Shimmer width={36} height={36} borderRadius={10} />
                <View style={{ marginLeft: 14, flex: 1 }}>
                  <Shimmer width={140} height={16} />
                  <Shimmer width={100} height={12} style={{ marginTop: 6 }} />
                </View>
              </View>
              <View style={styles.menuRow}>
                <Shimmer width={36} height={36} borderRadius={10} />
                <View style={{ marginLeft: 14, flex: 1 }}>
                  <Shimmer width={160} height={16} />
                  <Shimmer width={110} height={12} style={{ marginTop: 6 }} />
                </View>
              </View>
            </>
          ) : (
            <>
              <MenuItem
                icon={<UserIcon size={18} color={theme.textSecondary} />}
                label="Edit Profile"
                description="Change your name"
                onPress={() => setShowEditModal(true)}
              />
              <MenuItem
                icon={<Mail size={18} color={theme.textSecondary} />}
                label="Email address"
                description={profile?.email || "Add an email"}
                onPress={() =>
                  router.push({
                    pathname: "/(sidebar)/change_contact",
                    params: { kind: "email" },
                  })
                }
              />
              <MenuItem
                icon={<Phone size={18} color={theme.textSecondary} />}
                label="Phone number"
                description={
                  `${profile?.countryCode || ""} ${profile?.phoneNumber || ""}`.trim() ||
                  "Add a number"
                }
                onPress={() =>
                  router.push({
                    pathname: "/(sidebar)/change_contact",
                    params: { kind: "phone" },
                  })
                }
              />
              <MenuItem
                icon={<MapPin size={18} color={theme.textSecondary} />}
                label="Delivery Locations"
                description="Saved pickups & drop-offs from your deliveries"
                onPress={() => router.push("/(sidebar)/delivery_places")}
              />
              <MenuItem
                icon={<SettingsIcon size={18} color={theme.textSecondary} />}
                label="Settings"
                description="Theme, promotional emails and more"
                onPress={() => router.push("/(sidebar)/settings")}
              />
              <MenuItem
                icon={<Bell size={18} color={theme.textSecondary} />}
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
                    trackColor={{
                      false: theme.switchTrackOff,
                      true: theme.primary,
                    }}
                    thumbColor="#fff"
                  />
                }
              />
            </>
          )}
        </SectionCard>

        {/* Support Section */}
        <SectionCard title="SUPPORT">
          <MenuItem
            icon={<ShieldCheck size={18} color={theme.textSecondary} />}
            label="Privacy Policy"
            onPress={() =>
              Linking.openURL(`${WEB_BASE_URL}/app/privacy-policy`)
            }
          />
          <MenuItem
            icon={<FileText size={18} color={theme.textSecondary} />}
            label="Terms of Service"
            onPress={() => Linking.openURL(`${WEB_BASE_URL}/app/terms-of-use`)}
          />
          <MenuItem
            icon={<FileText size={18} color={theme.textSecondary} />}
            label="FAQs"
            isLast
            onPress={() => Linking.openURL("https://www.pickars.com/app/faqs")}
          />
        </SectionCard>
      </ScrollView>

      <EditProfileModal
        visible={showEditModal}
        onClose={() => setShowEditModal(false)}
        currentFirstName={profile?.firstName || ""}
        currentLastName={profile?.lastName || ""}
        onSave={handleEditProfile}
        loading={updatingProfile}
      />

      <ConfirmBottomModal
        visible={showDisableNotifPrompt}
        onClose={() => setShowDisableNotifPrompt(false)}
        icon={<BellOff size={22} color={tc(ACCENT)} />}
        title="Turn off notifications?"
        message="You won't receive live delivery updates or rider alerts on this device."
        confirmLabel="Turn off"
        cancelLabel="Keep on"
        danger
        onConfirm={disablePush}
      />

      <ConfirmBottomModal
        visible={showRemovePhoto}
        onClose={() => setShowRemovePhoto(false)}
        icon={<Trash2 size={22} color={tc(ACCENT)} />}
        title="Remove profile photo?"
        message="Your photo will be replaced with the default avatar. You can add a new one any time."
        confirmLabel="Remove photo"
        cancelLabel="Keep photo"
        danger
        onConfirm={removeAvatar}
      />

      <ConfirmBottomModal
        visible={showBlockedNotifPrompt}
        onClose={() => setShowBlockedNotifPrompt(false)}
        icon={<Bell size={22} color={theme.text} />}
        title="Notifications blocked"
        message="Enable notifications for Pickars in your device settings to get delivery updates."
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

const styles = themedSheet({
  container: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  heroSection: {
    alignItems: "center",
    marginBottom: 24,
  },
  removePhotoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  avatarRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatarImg: {
    width: "100%",
    height: "100%",
    borderRadius: 44,
  },
  avatarBusy: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  editBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
  },
  walletBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: RADIUS.lg,
    marginBottom: 24,
  },
  walletIconWrap: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: "rgba(255,0,0,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    letterSpacing: 1.2,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionCard: {
    borderRadius: RADIUS.lg,
    overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: "85%",
  },
  sheetBody: { flexGrow: 0, flexShrink: 1 },
  sheetHandleWrap: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 6,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  alertBody: {
    paddingHorizontal: 22,
    paddingTop: 12,
    alignItems: "center",
  },
  alertIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15.5,
  },
  cancelButton: {
    paddingVertical: 15,
    paddingHorizontal: 22,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButton: {
    paddingVertical: 15,
    borderRadius: RADIUS.pill,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
  },
});
