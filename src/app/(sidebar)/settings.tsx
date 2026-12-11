import React, { useCallback, useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Image } from "expo-image";
import {
  Bug,
  ChevronRight,
  CircleHelp,
  FileText,
  KeyRound,
  LayoutPanelTop,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Monitor,
  Moon,
  Phone,
  ShieldCheck,
  Smartphone,
  Cake,
  Sun,
  Wallet,
} from "lucide-react-native";
import { useTheme, type ThemeMode } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { AppText } from "@/components/texts/AppText";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import {
  Group,
  PillButton,
  Row,
  ScreenHeader,
  Segmented,
  Toggle,
  ngn,
} from "@/components/ui/kit";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { getUserProfile, selectUserProfile } from "@/store/slices/user";
import { useApplyProfile } from "@/hooks/profile/useApplyProfile";
import { accountApi } from "@/services/api/rewards.api";
import { getErrorMessage } from "@/services/api/errors";
import { useToast } from "@/contexts/ToastContext";
import { WEB_BASE_URL } from "@/config/env";
import { useShakeToReportSetting } from "@/services/diagnostics/shakePrefs";
import {
  isSupported as liveActivitiesSupported,
  runPreview as runLiveActivityPreview,
  useLiveActivitySetting,
} from "@/services/liveActivity";
import { requestBugReport } from "@/services/diagnostics/bugReportBus";
import { BirthdaySheet } from "@/components/birthday/BirthdaySheet";
import { birthdayApi, type BirthdayStatus } from "@/services/api/birthday.api";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const DEFAULT_AVATAR = require("../../../assets/images/rider.png");

const titleCase = (s = "") => s.replace(/\b\w/g, (c) => c.toUpperCase());

export default function SettingsPage() {
  const { theme, mode, setMode } = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const profile = useAppSelector(selectUserProfile);
  const { logout } = useAuth();
  const toast = useToast();
  const applyProfile = useApplyProfile();

  const [marketing, setMarketing] = useState<boolean>(
    profile?.promotionNotifications !== false,
  );
  const [savingMarketing, setSavingMarketing] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [birthdayOpen, setBirthdayOpen] = useState(false);
  const [bday, setBday] = useState<BirthdayStatus | null>(null);
  const birthday = bday?.birthday ?? null;
  useFocusEffect(
    useCallback(() => {
      birthdayApi.status().then(setBday).catch(() => undefined);
    }, [])
  );
  const [deliveryPin, setDeliveryPin] = useState<boolean>(profile?.requireDeliveryPin === true);
  const [savingPin, setSavingPin] = useState(false);
  const [shakeOn, setShakeOn] = useShakeToReportSetting();

  // Live Activities: the delivery card on the Lock Screen / Dynamic Island.
  // iOS-only, and the row is hidden entirely where the OS can't show one
  // (Android, iOS < 16.1, or Live Activities switched off for Pickars in iOS
  // Settings) rather than offering a switch that would do nothing.
  const [liveActivities, setLiveActivities] = useLiveActivitySetting();
  const showLiveActivities = (Platform.OS === "ios" || Platform.OS === "android") && liveActivitiesSupported();

  const onLiveActivities = (next: boolean) => {
    setLiveActivities(next);
    toast.addToast(
      next
        ? "Your deliveries will show on the Lock Screen and Dynamic Island while they're live."
        : "Deliveries won't show on your Lock Screen. You'll still get normal notifications.",
      "success",
      next ? "Live updates on" : "Live updates off",
    );
  };

  useEffect(() => {
    if (profile && typeof profile.requireDeliveryPin === "boolean") setDeliveryPin(profile.requireDeliveryPin);
  }, [profile?.requireDeliveryPin]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDeliveryPin = async (next: boolean) => {
    setDeliveryPin(next);
    setSavingPin(true);
    try {
      const saved = await accountApi.setDeliveryPin(next);
      await applyProfile({ requireDeliveryPin: saved });
      toast.addToast(
        saved
          ? "New orders get a 4-digit PIN. Share it with the receiver — the rider needs it to finish the delivery."
          : "New orders won't need a Delivery PIN.",
        "success",
        saved ? "Delivery PIN on" : "Delivery PIN off",
      );
    } catch (e) {
      setDeliveryPin(!next);
      toast.addToast(getErrorMessage(e, "Please try again."), "error", "Couldn't save");
    } finally {
      setSavingPin(false);
    }
  };

  // Refresh when the screen comes back (e.g. after changing email/phone).
  useFocusEffect(
    useCallback(() => {
      dispatch(getUserProfile())
        .unwrap()
        .catch(() => undefined);
    }, [dispatch]),
  );

  useEffect(() => {
    if (profile)
      setMarketing(
        profile.marketingEmails ?? profile.promotionNotifications !== false,
      );
  }, [profile?.marketingEmails, profile?.promotionNotifications]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMarketing = async (next: boolean) => {
    setMarketing(next);
    setSavingMarketing(true);
    try {
      const saved = await accountApi.setMarketing(next);
      await applyProfile({
        marketingEmails: saved,
        promotionNotifications: saved,
        newsletterSubscription: saved,
      });
      toast.addToast(
        saved
          ? "We'll email you offers and news."
          : "You won't get promotional emails.",
        "success",
        saved ? "Subscribed" : "Unsubscribed",
      );
    } catch (e) {
      setMarketing(!next);
      toast.addToast(
        getErrorMessage(e, "Please try again."),
        "error",
        "Couldn't save",
      );
    } finally {
      setSavingMarketing(false);
    }
  };

  const name =
    titleCase(
      `${profile?.firstName || ""} ${profile?.lastName || ""}`.trim(),
    ) || "Your account";
  const phone = profile?.phoneNumber
    ? `${profile?.countryCode || ""} ${profile.phoneNumber}`.trim()
    : "";
  const avatar = profile?.imageUrl as string | undefined;

  const themeOptions: {
    key: ThemeMode;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: "system",
      label: "System",
      icon: (
        <Monitor
          size={15}
          color={mode === "system" ? theme.text : theme.muted}
        />
      ),
    },
    {
      key: "light",
      label: "Light",
      icon: (
        <Sun size={15} color={mode === "light" ? theme.text : theme.muted} />
      ),
    },
    {
      key: "dark",
      label: "Dark",
      icon: (
        <Moon size={15} color={mode === "dark" ? theme.text : theme.muted} />
      ),
    },
  ];

  const ic = (Icon: any) => (
    <Icon size={19} color={theme.textSecondary} strokeWidth={1.8} />
  );

  return (
    <View style={[s.screen, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Settings" />
      <ScrollView
        contentContainerStyle={s.body}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile card */}
        <Pressable
          onPress={() => router.push("/(sidebar)/profile")}
          style={({ pressed }) => [
            s.profileCard,
            {
              backgroundColor: pressed ? theme.surfaceAlt : theme.surface,
              borderColor: theme.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
        >
          <Image
            source={avatar ? { uri: avatar } : DEFAULT_AVATAR}
            style={s.avatar}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
          <View style={{ flex: 1, marginLeft: 14 }}>
            <AppText
              size={17}
              weight="semibold"
              color={theme.text}
              numberOfLines={1}
            >
              {name}
            </AppText>
            <AppText
              size={13}
              color={theme.muted}
              numberOfLines={1}
              style={{ marginTop: 2 }}
            >
              {profile?.email || phone || "Tap to view profile"}
            </AppText>
          </View>
          <ChevronRight size={18} color={theme.muted} />
        </Pressable>

        <Group title="Appearance" index={1}>
          <View>
            <AppText
              size={15}
              color={theme.text}
              style={{ marginLeft: 16, marginTop: 14 }}
            >
              Theme
            </AppText>
            <View style={{ paddingHorizontal: 12 }}>
              <Segmented
                options={themeOptions}
                value={mode}
                onChange={setMode}
              />
            </View>
          </View>
        </Group>

        <Group title="Account" index={2}>
          <Row
            icon={ic(Wallet)}
            label="Pickars Coins"
            value={ngn(profile?.walletBalance as number)}
            onPress={() => router.push("/(sidebar)/wallet")}
          />
          <Row
            icon={ic(MapPin)}
            label="Delivery Locations"
            value="Saved places"
            onPress={() => router.push("/delivery_places")}
          />
          <Row
            icon={ic(Mail)}
            label="Email address"
            value={profile?.email || "Add email"}
            onPress={() =>
              router.push({
                pathname: "/(sidebar)/change_contact",
                params: { kind: "email" },
              })
            }
          />
          <Row
            icon={ic(Cake)}
            label="Birthday"
            value={birthday ? `${birthday.day} ${MONTHS[birthday.month - 1]}` : "Add"}
            onPress={() => setBirthdayOpen(true)}
          />
          <Row
            icon={ic(Smartphone)}
            label="Devices"
            value="Signed in"
            onPress={() => router.push("/(sidebar)/devices")}
          />
          <Row
            icon={ic(Phone)}
            label="Phone number"
            value={phone}
            onPress={() =>
              router.push({
                pathname: "/(sidebar)/change_contact",
                params: { kind: "phone" },
              })
            }
          />
        </Group>

        <Group title="Notifications" index={3}>
          <Row
            icon={ic(Megaphone)}
            label="Offers & promotions"
            description="Emails about discounts, vouchers and news"
            right={
              <Toggle
                value={marketing}
                onValueChange={onMarketing}
                disabled={savingMarketing}
              />
            }
          />
        </Group>

        <Group title="Deliveries" index={4}>
          <Row
            icon={ic(KeyRound)}
            label="Require Delivery PIN"
            description="The rider must enter a 4-digit PIN from the receiver to complete each delivery"
            right={<Toggle value={deliveryPin} onValueChange={onDeliveryPin} disabled={savingPin} />}
          />
          {showLiveActivities && (
            <Row
              icon={ic(LayoutPanelTop)}
              label="Live delivery updates"
              description="Follow your delivery on the Lock Screen and Dynamic Island, and get a reminder if you leave a booking unfinished"
              right={<Toggle value={liveActivities} onValueChange={onLiveActivities} />}
            />
          )}

          {__DEV__ && showLiveActivities && (
            <Row
              icon={ic(LayoutPanelTop)}
              label="Preview Live Activity (dev)"
              description="Plays a sample delivery through every stage so the Lock Screen card and Dynamic Island can be checked without a booking"
              onPress={async () => {
                const ok = await runLiveActivityPreview();
                toast.addToast(
                  ok
                    ? "Lock the screen or swipe up to watch it run."
                    : "This build has no widget extension, so there is nothing to show.",
                  ok ? "success" : "error",
                  ok ? "Preview started" : "Not available",
                );
              }}
            />
          )}
        </Group>

        <Group title="Help" index={4}>
          <Row
            icon={ic(Smartphone)}
            label="Shake to report a bug"
            description="Shake your phone twice to send us a bug report"
            right={<Toggle value={shakeOn} onValueChange={setShakeOn} />}
          />
          <Row icon={ic(Bug)} label="Report a bug" description="Tell us what went wrong — device details are attached" onPress={requestBugReport} />
        </Group>

        <Group title="Support" index={4}>
          <Row
            icon={ic(CircleHelp)}
            label="FAQ"
            onPress={() => Linking.openURL(`${WEB_BASE_URL}/app/faqs`)}
          />
          <Row
            icon={ic(FileText)}
            label="Terms of service"
            onPress={() => Linking.openURL(`${WEB_BASE_URL}/app/terms-of-use`)}
          />
          <Row
            icon={ic(ShieldCheck)}
            label="Privacy policy"
            onPress={() =>
              Linking.openURL(`${WEB_BASE_URL}/app/privacy-policy`)
            }
          />
        </Group>

        <PillButton
          title="Log Out"
          variant="danger"
          icon={<LogOut size={18} color={theme.primary} />}
          onPress={() => setConfirmLogout(true)}
          style={{ marginTop: 8 }}
        />
      </ScrollView>

      <BottomPrompt
        visible={confirmLogout}
        onRequestClose={() => setConfirmLogout(false)}
        eyebrow="SIGN OUT"
        title="Log out of Pickars?"
        message="You'll need to sign in again to book deliveries."
        confirmLabel="Log out"
        cancelLabel="Cancel"
        danger
        onConfirm={() => {
          setConfirmLogout(false);
          logout().catch(() => router.replace("/(auth)/login"));
        }}
      />
      <BirthdaySheet
        visible={birthdayOpen}
        initial={birthday}
        offer={bday?.offer}
        onClose={() => setBirthdayOpen(false)}
        onSaved={setBday}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48 },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 18,
  },
  avatar: { width: 56, height: 56, borderRadius: 28 },
});
