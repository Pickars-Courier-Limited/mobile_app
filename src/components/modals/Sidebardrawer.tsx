import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  View,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StyleSheet,
  Animated,
  Dimensions,
  Platform,
  StatusBar,
  Image,
  ScrollView,
  Easing,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";

// Import the standalone animated rider map
import AnimatedRiderMap from "@/components/animations/AnimatedRiderMap";
import { removeAuthToken } from "@/api/authStorage";
import { useAuth } from "@/contexts/AuthContext";
import { useDispatch, useSelector } from "react-redux";
import { getUserProfile, selectUserProfile } from "@/api/User/userSlice";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(340, SCREEN_WIDTH * 0.95);

const USER_PROFILE_KEY = "@pickars_user_profile";

/**
 * VISUAL IDENTITY — "Waybill"
 */
const INK = "#17140F";
const ACCENT = "#ff0000";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});

const STATUS_BAR_HEIGHT =
  Platform.OS === "android" ? StatusBar.currentHeight || 24 : 44;

const DEFAULT_AVATAR = require("../../../assets/images/rider.png");

const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
};

type SidebarDrawerProps = {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  userAvatarUrl?: string;
};

// ==================== ASYNC STORAGE HELPERS ====================
const saveProfileToStorage = async (profile: any) => {
  try {
    await AsyncStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
  } catch (e) {
    console.log("Failed to save profile to storage", e);
  }
};

const loadProfileFromStorage = async (): Promise<any | null> => {
  try {
    const stored = await AsyncStorage.getItem(USER_PROFILE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch (e) {
    console.log("Failed to load profile from storage", e);
    return null;
  }
};

const getInitials = (name?: string): string => {
  const trimmed = (name || "").trim();
  if (!trimmed) return "U";
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const MENU_ITEMS = [
  {
    key: "profile",
    label: "Profile",
    description: "Manage your account and personal details",
    icon: "person-outline" as const,
    route: "(sidebar)/profile",
  },
  {
    key: "orders",
    label: "Your Rides",
    description: "Track current and past deliveries",
    icon: "receipt-outline" as const,
    route: "(sidebar)/ride_history",
  },
  {
    key: "settings",
    label: "Settings",
    description: "App preferences and security",
    icon: "settings-outline" as const,
    route: "/settings",
  },
];

// Simple Shimmer Loader Component
const Shimmer = ({ style }: { style?: any }) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const shimmerLoop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    shimmerLoop.start();
    return () => shimmerLoop.stop();
  }, [shimmerAnim]);

  const translateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-200, 200],
  });

  return (
    <View
      style={[
        style,
        { overflow: "hidden", backgroundColor: "rgba(255,255,255,0.08)" },
      ]}
    >
      <Animated.View
        style={{
          ...StyleSheet.absoluteFillObject,
          transform: [{ translateX }],
          backgroundColor: "rgba(255,255,255,0.3)",
        }}
      />
    </View>
  );
};

export function SidebarDrawer({
  visible,
  onClose,
  userName = "pickars man",
  userEmail = "",
  userAvatarUrl,
}: SidebarDrawerProps) {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { logout } = useAuth();
  const reduxProfile = useSelector(selectUserProfile);
  const dispatch = useDispatch();

  const [profile, setProfile] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Drawer entry animations
  const translateX = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

  // Logout confirmation modal animations
  const logoutSlideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const logoutBackdropOpacity = useRef(new Animated.Value(0)).current;

  const [showLogoutModal, setShowLogoutModal] = useState(false);

  // ==================== PROFILE FETCH + CACHE ====================
  useEffect(() => {
    if (!visible) return;

    const initializeProfile = async () => {
      setLoadingProfile(true);

      // First: Load cached profile from AsyncStorage for instant display
      const cachedProfile = await loadProfileFromStorage();
      if (cachedProfile) {
        setProfile(cachedProfile);
      } else if (reduxProfile) {
        setProfile(reduxProfile);
      }

      // Then: Fetch fresh profile and update cache
      try {
        const freshProfile = await dispatch(getUserProfile()).unwrap();
        setProfile(freshProfile);
        await saveProfileToStorage(freshProfile);
      } catch (error) {
        console.error("Failed to fetch fresh profile:", error);
        // Keep cached version
      } finally {
        setLoadingProfile(false);
      }
    };

    initializeProfile();
  }, [visible]);

  // Drawer Animation
  useEffect(() => {

    if (visible) {
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          friction: 10,
          tension: 5,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          friction: 10,
          tension: 5,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 5,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateX, {
          toValue: -DRAWER_WIDTH,
          duration: 10,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0.95,
          duration: 7,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 10,
          useNativeDriver: true,
        }),
      ]).start();
    }

    return () => {
   
    };
  }, [visible]);

  const drawerBg = theme.newBg || (isDark ? "#0B0B0D" : "#F8F8FA");
  const cardBg = isDark ? "rgba(255,255,255,0.07)" : "#FFFFFF";
  const cardBorder = isDark ? "rgba(255,255,255,0.08)" : "rgba(20,19,15,0.07)";
  const sectionLabelColor = isDark
    ? "rgba(255,255,255,0.48)"
    : "rgba(0,0,0,0.45)";
  const routeLineColor = isDark
    ? "rgba(232,89,12,0.45)"
    : "rgba(232,89,12,0.55)";

  const handleNavigate = (route: string) => {
    router.push(route as any);
    setTimeout(() => onClose(), 100);
  };

  const openLogoutConfirm = () => {
    setShowLogoutModal(true);
    Animated.parallel([
      Animated.spring(logoutSlideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 70,
        friction: 12,
      }),
      Animated.timing(logoutBackdropOpacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const capitalize = (name = "") =>
    name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();

  const closeLogoutModal = () => {
    Animated.parallel([
      Animated.timing(logoutSlideAnim, {
        toValue: SCREEN_HEIGHT,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.timing(logoutBackdropOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => setShowLogoutModal(false));
  };

  const confirmLogout = async () => {
    setShowLogoutModal(false);
    try {
      await removeAuthToken();
      await logout();
      // Optional: Clear cached profile on logout
      await AsyncStorage.removeItem(USER_PROFILE_KEY);
    } catch (error) {
      console.error("Logout error:", error);
      router.replace("/(auth)/onboarding");
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />

      <View style={StyleSheet.absoluteFill}>
        {/* Backdrop */}
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: "rgba(0,0,0,0.45)", opacity: backdropOpacity },
            ]}
          />
        </TouchableWithoutFeedback>

        {/* Drawer Container */}
        <Animated.View
          style={[
            styles.drawer,
            {
              backgroundColor: drawerBg,
              transform: [{ translateX }, { scale: scaleAnim }],
            },
          ]}
        >
          {/* Ink header */}
          <View style={[styles.header, { paddingTop: STATUS_BAR_HEIGHT + 48 }]}>
            <View style={styles.identityRow}>
              {/* Avatar with shimmer */}
              <View style={styles.avatarRing}>
                {loadingProfile && !profile ? (
                  <Shimmer
                    style={{ width: "100%", height: "100%", borderRadius: 18 }}
                  />
                ) : userAvatarUrl || profile?.avatar ? (
                  <Image
                    source={{ uri: userAvatarUrl || profile?.avatar }}
                    style={styles.avatarImg}
                  />
                ) : (
                  <Image source={DEFAULT_AVATAR} style={styles.avatarImg} />
                )}
              </View>

              <View style={{ marginLeft: 12, flex: 1 }}>
                {loadingProfile && !profile ? (
                  <>
                    <Shimmer
                      style={{
                        width: "65%",
                        height: 18,
                        borderRadius: 4,
                        marginBottom: 6,
                      }}
                    />
                    <Shimmer
                      style={{ width: "85%", height: 13, borderRadius: 4 }}
                    />
                  </>
                ) : (
                  <>
                    <AppText
                      size={16}
                      weight="bold"
                      color="#FFFFFF"
                      numberOfLines={1}
                    >
                      {capitalize(
                        profile?.firstName || profile?.lastName || userName
                      )}
                    </AppText>
                    <AppText
                      size={12}
                      color="rgba(255,255,255,0.55)"
                      style={styles.monoText}
                      numberOfLines={2}
                    >
                      {profile?.email || userEmail || getInitials(userName)}
                    </AppText>
                  </>
                )}
              </View>

              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                activeOpacity={0.8}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Perforated tear-edge */}
          <View style={[styles.perforationRow, { backgroundColor: drawerBg }]}>
            {Array.from({ length: 15 }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.perfHole,
                  { backgroundColor: INK, marginTop: -6 },
                ]}
              />
            ))}
          </View>

          {/* Menu Content */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <AppText
              size={11}
              weight="bold"
              color={sectionLabelColor}
              style={[styles.sectionLabel, styles.monoText]}
            >
              YOUR ROUTE
            </AppText>

            <View style={styles.routeGroup}>
              <View
                pointerEvents="none"
                style={[styles.routeLine, { borderLeftColor: routeLineColor }]}
              />

              {MENU_ITEMS.map((item) => {
                const isActive = pathname === item.route;
                return (
                  <TouchableOpacity
                    key={item.key}
                    activeOpacity={0.88}
                    style={[
                      styles.menuCard,
                      {
                        backgroundColor: isActive ? ACCENT : cardBg,
                        borderColor: isActive ? ACCENT : cardBorder,
                      },
                    ]}
                    onPress={() => handleNavigate(item.route)}
                  >
                    <View
                      style={[
                        styles.menuIconWrap,
                        {
                          backgroundColor: isActive
                            ? "rgba(255,255,255,0.2)"
                            : INK,
                          transform: [{ rotate: isActive ? "0deg" : "-6deg" }],
                        },
                      ]}
                    >
                      <Ionicons name={item.icon} size={19} color="#fff" />
                    </View>

                    <View style={{ marginLeft: 14, flex: 1 }}>
                      <AppText
                        size={15}
                        weight="bold"
                        color={isActive ? "#FFFFFF" : theme.text}
                      >
                        {item.label}
                      </AppText>
                      <AppText
                        size={11.5}
                        color={isActive ? "rgba(255,255,255,0.85)" : theme.gray}
                      >
                        {item.description}
                      </AppText>
                    </View>

                    {isActive && <View style={styles.activeDot} />}
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[
                styles.menuCard,
                styles.logoutCard,
                { backgroundColor: "transparent", borderColor: cardBorder },
              ]}
              onPress={openLogoutConfirm}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.menuIconWrap,
                  {
                    backgroundColor: "transparent",
                    borderWidth: 1.5,
                    borderColor: theme.gray,
                  },
                ]}
              >
                <Ionicons name="log-out-outline" size={19} color={theme.gray} />
              </View>
              <View style={{ marginLeft: 14, flex: 1 }}>
                <AppText size={15} weight="bold" color={theme.text}>
                  Logout
                </AppText>
                <AppText size={11.5} color={theme.gray}>
                  Sign out of your account
                </AppText>
              </View>
            </TouchableOpacity>
          </ScrollView>

          <View style={{ marginTop: 64 }}>
            {/* <AnimatedRiderMap
              width="100%"
              height={Platform.OS === "ios" ? 45 : 45}
              riderColor={ACCENT}
              showGrid={true}
              autoPlay={visible}
            /> */}
          </View>
        </Animated.View>
      </View>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="none"
        onRequestClose={closeLogoutModal}
      >
        <TouchableWithoutFeedback onPress={closeLogoutModal}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: "rgba(0,0,0,0.65)",
                opacity: logoutBackdropOpacity,
              },
            ]}
          />
        </TouchableWithoutFeedback>

        <Animated.View
          style={[
            styles.bottomModalContainer,
            { transform: [{ translateY: logoutSlideAnim }] },
          ]}
        >
          <View
            style={[
              styles.bottomModal,
              { backgroundColor: isDark ? "#1C1C1E" : "#FFFFFF" },
            ]}
          >
            <View style={styles.tearRow}>
              {Array.from({ length: 10 }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.tearDash,
                    {
                      backgroundColor: isDark
                        ? "rgba(255,255,255,0.22)"
                        : "rgba(0,0,0,0.16)",
                    },
                  ]}
                />
              ))}
            </View>

            <AppText
              size={11}
              weight="bold"
              color={ACCENT}
              style={[
                styles.monoText,
                { letterSpacing: 1.5, marginBottom: 10 },
              ]}
            >
              END OF ROUTE
            </AppText>

            <AppText
              size={20}
              weight="bold"
              color={theme.text}
              style={{ marginBottom: 8 }}
            >
              Logout?
            </AppText>

            <AppText
              size={15}
              color={theme.gray}
              style={{ textAlign: "center", marginBottom: 32, lineHeight: 22 }}
            >
              Are you sure you want to sign out of your account?
            </AppText>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.cancelButton,
                  {
                    borderColor: isDark
                      ? "rgba(255,255,255,0.18)"
                      : "rgba(0,0,0,0.14)",
                  },
                ]}
                onPress={closeLogoutModal}
              >
                <AppText size={16} weight="medium" color={theme.text}>
                  Cancel
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.logoutButton]}
                onPress={confirmLogout}
              >
                <AppText size={16} weight="medium" color="#fff">
                  Logout
                </AppText>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  drawer: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    overflow: "hidden",
  },
  header: {
    backgroundColor: INK,
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: ACCENT,
    padding: 2,
    overflow: "hidden",
  },
  avatarImg: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    backgroundColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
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
    width: 9,
    height: 9,
    borderRadius: 199,
    backgroundColor: "#0B0B0D",
  },
  monoText: {
    fontFamily: MONO,
  },
  sectionLabel: {
    letterSpacing: 1.5,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 48,
    paddingBottom: 40,
  },
  routeGroup: {
    position: "relative",
    marginBottom: 4,
  },
  routeLine: {
    position: "absolute",
    left: 32,
    top: 22,
    bottom: 30,
    borderLeftWidth: 2,
    borderStyle: "dashed",
  },
  menuCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: RADIUS.lg,
    marginBottom: 8,
    borderWidth: 1,
  },
  logoutCard: {
    marginTop: 14,
  },
  menuIconWrap: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    justifyContent: "center",
    alignItems: "center",
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },

  /* Bottom Modal Styles */
  bottomModalContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  bottomModal: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 48,
    alignItems: "center",
  },
  tearRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginBottom: 22,
  },
  tearDash: {
    width: 5,
    height: 3,
    borderRadius: 1.5,
    marginHorizontal: 2.5,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  modalButton: {
    flex: 1,
    height: 56,
    borderRadius: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelButton: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
  },
  logoutButton: {
    backgroundColor: "#ff0000",
  },
});
