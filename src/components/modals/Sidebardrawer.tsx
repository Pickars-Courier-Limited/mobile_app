import { FadeInUp } from "@/theme/animations";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import React, { useEffect, useState } from "react";
import {
  Modal,
  View,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  StatusBar,
  ScrollView,
} from "react-native";
import { Image } from "expo-image";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  isCallToggleAdmin,
  isPushAdmin,
  isSupportAdmin,
} from "@/config/admins";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { useAuth } from "@/contexts/AuthContext";
import { refreshWalletBalance } from "@/components/app/WalletSync";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { getUserProfile, selectUserProfile } from "@/store/slices/user";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(320, SCREEN_WIDTH * 0.86);

const USER_PROFILE_KEY = "@pickars_user_profile";

const STATUS_BAR_HEIGHT =
  Platform.OS === "android" ? StatusBar.currentHeight || 24 : 52;

const DEFAULT_AVATAR = require("../../../assets/images/rider.png");

// Survives parent remounts (e.g. when toggling theme or returning from a route)
let keepDrawerOpen = false;

type SidebarDrawerProps = {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  userAvatarUrl?: string;
};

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
    description: "Account & personal details",
    icon: "person-outline" as const,
    route: "(sidebar)/profile",
  },
  {
    key: "orders",
    label: "Your Rides",
    description: "Current & past deliveries",
    icon: "receipt-outline" as const,
    route: "(sidebar)/ride_history",
  },
  {
    key: "support",
    label: "Support",
    description: "Report a ride or message us",
    icon: "headset-outline" as const,
    route: "/support",
  },
  {
    key: "settings",
    label: "Settings",
    description: "Preferences & security",
    icon: "settings-outline" as const,
    route: "/settings",
  },
];

const ADMIN_ITEM = {
  key: "admin",
  label: "Admin",
  description: "Bonuses, vouchers, calls & push",
  icon: "shield-checkmark-outline" as const,
  route: "/admin",
};

const SUPPORT_INBOX_ITEM = {
  key: "support_inbox",
  label: "Support inbox",
  description: "Reports, complaints & messages",
  icon: "file-tray-full-outline" as const,
  route: "/support_inbox",
};

const Skeleton = ({ style, color }: { style?: any; color: string }) => (
  <View style={[style, { backgroundColor: color, overflow: "hidden" }]} />
);

export function SidebarDrawer({
  visible,
  onClose,
  userName = "pickars man",
  userEmail = "",
  userAvatarUrl,
}: SidebarDrawerProps) {
  const { theme, isDark, toggleTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { logout } = useAuth();
  const reduxProfile = useAppSelector(selectUserProfile);
  const dispatch = useAppDispatch();

  const [isOpen, setIsOpen] = useState(visible || keepDrawerOpen);
  const [profile, setProfile] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  // Open whenever parent sets visible=true, and remember it across remounts
  useEffect(() => {
    if (visible) {
      keepDrawerOpen = true;
      setIsOpen(true);
    }
  }, [visible]);

  const handleClose = () => {
    keepDrawerOpen = false;
    setIsOpen(false);
    onClose();
  };

  const isAdmin =
    isCallToggleAdmin(profile?.email) || isPushAdmin(profile?.email);

  useEffect(() => {
    if (!isOpen) return;

    const initializeProfile = async () => {
      setLoadingProfile(true);
      const cachedProfile = await loadProfileFromStorage();
      if (cachedProfile) {
        setProfile(cachedProfile);
      } else if (reduxProfile) {
        setProfile(reduxProfile);
      }

      try {
        const freshProfile = await dispatch(getUserProfile()).unwrap();
        setProfile(freshProfile);
        await saveProfileToStorage(freshProfile);
      } catch (error) {
        console.error("Failed to fetch fresh profile:", error);
      } finally {
        setLoadingProfile(false);
      }
    };

    initializeProfile();
  }, [isOpen]);

  const walletBalance = Number(
    (reduxProfile as any)?.walletBalance ?? profile?.walletBalance ?? 0,
  );
  const coinText = `₦${walletBalance.toLocaleString("en-NG", {
    maximumFractionDigits: 2,
  })}`;

  useEffect(() => {
    if (isOpen) refreshWalletBalance(dispatch);
  }, [isOpen, dispatch]);

  useEffect(() => {
    if (reduxProfile) {
      setProfile((p: any) => ({ ...(p || {}), ...reduxProfile }));
    }
  }, [reduxProfile]);

  // Keep the drawer open when navigating so returning to Home keeps it open
  const handleNavigate = (route: string) => {
    keepDrawerOpen = true;
    router.push(route as any);
  };

  // Keep the drawer open when toggling light/dark mode
  const handleToggleTheme = () => {
    keepDrawerOpen = true;
    toggleTheme();
  };

  const capitalize = (name = "") =>
    name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();

  const confirmLogout = async () => {
    setShowLogoutModal(false);
    keepDrawerOpen = false;
    setIsOpen(false);
    onClose();
    try {
      await logout();
    } catch (error) {
      console.error("Logout error:", error);
      router.replace("/(auth)/login");
    }
  };

  const supportAdmin = isSupportAdmin(profile?.email);
  const navItems = [
    ...MENU_ITEMS,
    ...(supportAdmin ? [SUPPORT_INBOX_ITEM] : []),
    ...(isAdmin ? [ADMIN_ITEM] : []),
  ];
  const avatarUri = profile?.imageUrl || userAvatarUrl || profile?.avatar;

  if (!isOpen) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlayRoot]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* Backdrop */}
      <BlurBackdrop onPress={handleClose} />

      {/* Drawer */}
      <View style={[styles.drawer, { backgroundColor: theme.background }]}>
        {/* Top Header */}
        <View style={[styles.header, { paddingTop: STATUS_BAR_HEIGHT + 12 }]}>
          <View style={styles.identityRow}>
            <View
              style={[styles.avatarWrap, { backgroundColor: theme.surface }]}
            >
              {loadingProfile && !profile ? (
                <Skeleton
                  color={theme.surface}
                  style={{ width: "100%", height: "100%", borderRadius: 24 }}
                />
              ) : avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={styles.avatarImg}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={0}
                />
              ) : (
                <Image
                  source={DEFAULT_AVATAR}
                  style={styles.avatarImg}
                  contentFit="cover"
                  transition={0}
                />
              )}
            </View>

            <View style={styles.identityText}>
              {loadingProfile && !profile ? (
                <>
                  <Skeleton
                    color={theme.surface}
                    style={{
                      width: "65%",
                      height: 16,
                      borderRadius: 6,
                      marginBottom: 6,
                    }}
                  />
                  <Skeleton
                    color={theme.surface}
                    style={{ width: "85%", height: 12, borderRadius: 6 }}
                  />
                </>
              ) : (
                <>
                  <AppText
                    size={17}
                    weight="bold"
                    color={theme.text}
                    numberOfLines={1}
                  >
                    {capitalize(
                      profile?.firstName || profile?.lastName || userName,
                    )}
                  </AppText>
                  <AppText
                    size={12.5}
                    color={theme.textSecondary}
                    numberOfLines={1}
                    style={{ marginTop: 2 }}
                  >
                    {profile?.email || userEmail || getInitials(userName)}
                  </AppText>
                </>
              )}
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={[styles.iconBtn, { backgroundColor: theme.surface }]}
                onPress={handleToggleTheme}
                activeOpacity={0.75}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel={
                  isDark ? "Switch to light mode" : "Switch to dark mode"
                }
              >
                <Ionicons
                  name={isDark ? "sunny-outline" : "moon-outline"}
                  size={17}
                  color={theme.text}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.iconBtn, { backgroundColor: theme.surface }]}
                onPress={handleClose}
                activeOpacity={0.75}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
              >
                <Ionicons name="close" size={18} color={theme.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Main Scrollable Content */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Wallet / Pickars Coins Card */}
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => handleNavigate("/(sidebar)/wallet")}
            style={[styles.coinsCard, { backgroundColor: theme.surface }]}
            accessibilityRole="button"
            accessibilityLabel={`Pickars Coins, ${coinText}. Open wallet`}
          >
            <View style={[styles.coinIcon, { backgroundColor: theme.primary }]}>
              <Ionicons name="wallet-outline" size={18} color="#FFFFFF" />
            </View>

            <View style={{ flex: 1, marginLeft: 12 }}>
              <AppText size={12} color={theme.textSecondary}>
                Pickars Coins
              </AppText>
              <AppText
                size={20}
                weight="bold"
                color={theme.text}
                style={{ marginTop: 1 }}
              >
                {coinText}
              </AppText>
            </View>

            <View
              style={[styles.coinPill, { backgroundColor: theme.background }]}
            >
              <AppText size={12} weight="medium" color={theme.text}>
                Wallet
              </AppText>
              <Ionicons
                name="chevron-forward"
                size={13}
                color={theme.textSecondary}
              />
            </View>
          </TouchableOpacity>

          {/* Section Label */}
          <AppText
            size={11}
            weight="bold"
            color={theme.muted}
            style={styles.sectionLabel}
          >
            MENU
          </AppText>

          {/* Navigation List */}
          <View style={styles.navList}>
            {navItems.map((item, menuIndex) => {
              const isActive = pathname === item.route;
              return (
                <FadeInUp key={item.key} index={menuIndex + 1} distance={6}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[
                      styles.navRow,
                      {
                        backgroundColor: isDark ? "transparent" : theme.surface,
                      },
                    ]}
                    onPress={() => handleNavigate(item.route)}
                  >
                    <View
                      style={[
                        styles.navIconWrap,
                        {
                          backgroundColor: isDark
                            ? theme.surface
                            : theme.background,
                        },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={18}
                        color={isActive ? theme.primary : theme.text}
                      />
                    </View>

                    <View style={styles.navTextWrap}>
                      <AppText
                        size={15}
                        weight={isActive ? "bold" : "medium"}
                        color={isActive ? theme.primary : theme.text}
                      >
                        {item.label}
                      </AppText>
                      <AppText size={12} color={theme.textSecondary}>
                        {item.description}
                      </AppText>
                    </View>

                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={isActive ? theme.primary : theme.muted}
                    />
                  </TouchableOpacity>
                </FadeInUp>
              );
            })}
          </View>
        </ScrollView>

        {/* Pinned Footer Logout */}
        <View style={[styles.footer, { borderTopColor: theme.hairline }]}>
          <TouchableOpacity
            style={styles.logoutRow}
            onPress={() => setShowLogoutModal(true)}
            activeOpacity={0.75}
          >
            <View
              style={[
                styles.navIconWrap,
                { backgroundColor: theme.primarySoft },
              ]}
            >
              <Ionicons name="log-out-outline" size={18} color={theme.danger} />
            </View>
            <View style={styles.navTextWrap}>
              <AppText size={15} weight="medium" color={theme.danger}>
                Log out
              </AppText>
              <AppText size={12} color={theme.textSecondary}>
                Sign out of your account
              </AppText>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Logout Confirmation Sheet */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="none"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <BlurBackdrop onPress={() => setShowLogoutModal(false)} />

        <View style={styles.sheetWrap}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: isDark ? theme.background : theme.surface },
            ]}
          >
            <View
              style={[styles.sheetHandle, { backgroundColor: theme.border }]}
            />

            <AppText
              size={19}
              weight="bold"
              color={theme.text}
              style={{ marginBottom: 8 }}
            >
              Log out?
            </AppText>

            <AppText
              size={14.5}
              color={theme.textSecondary}
              style={{ textAlign: "center", marginBottom: 28, lineHeight: 21 }}
            >
              Are you sure you want to sign out of your Pickars account?
            </AppText>

            <View style={styles.sheetButtons}>
              <TouchableOpacity
                style={[styles.sheetBtn, { backgroundColor: theme.background }]}
                onPress={() => setShowLogoutModal(false)}
                activeOpacity={0.8}
              >
                <AppText size={15} weight="medium" color={theme.text}>
                  Cancel
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sheetBtn, { backgroundColor: theme.primary }]}
                onPress={confirmLogout}
                activeOpacity={0.8}
              >
                <AppText size={15} weight="bold" color={theme.onPrimary}>
                  Log out
                </AppText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    zIndex: 50,
    elevation: 50,
  },
  drawer: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
  },
  avatarImg: {
    width: "100%",
    height: "100%",
  },
  identityText: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
  },
  coinsCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 20,
    marginBottom: 28,
  },
  coinIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  coinPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 7,
    borderRadius: 999,
  },
  sectionLabel: {
    letterSpacing: 1.2,
    marginBottom: 8,
    paddingHorizontal: 12,
  },
  navList: {
    gap: 4,
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  navIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  navTextWrap: {
    flex: 1,
    marginLeft: 14,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  logoutRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  sheetWrap: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 40 : 28,
    alignItems: "center",
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 22,
  },
  sheetButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  sheetBtn: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
});
