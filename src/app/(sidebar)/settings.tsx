import React, { useEffect, useState } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  Platform,
  StatusBar,
  Linking,
  Modal,
  KeyboardAvoidingView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useDispatch, useSelector } from "react-redux";
import {
  ChevronRight,
  ArrowLeft,
  Mail,
  Edit3,
  X,
  AlertCircle,
} from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import { AppDispatch } from "@/api/store";
import { getUserProfile } from "@/api/User/userSlice";

const INK = "#17140F";
const ACCENT = "#ff0000";
const MONO = Platform.select({
  ios: "Courier",
  android: "monospace",
  default: "monospace",
});
const BODY_FONT = "Lufga-Regular";

const DEFAULT_AVATAR = require("../../../assets/images/rider.png");

const RADIUS = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

// ────────────────────────────────────────────────
// Menu row (same as profile)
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
      <View style={[styles.menuIconWrap]}>{icon}</View>

      <View style={{ marginLeft: 12, flex: 1 }}>
        <AppText size={15} weight="medium" color={theme.text}>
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

// ────────────────────────────────────────────────
// Contact Admin Modal
// ────────────────────────────────────────────────
function ContactAdminModal({
  visible,
  onClose,
  currentEmail,
}: {
  visible: boolean;
  onClose: () => void;
  currentEmail: string;
}) {
  const { theme, isDark } = useTheme();
  const cardBg = isDark ? "#141416" : "#FFFFFF";

  const handleContactAdmin = () => {
    const subject = encodeURIComponent("Request to Change Email Address");
    const body = encodeURIComponent(
      `Current Email: ${currentEmail}\n\nNew Email: [Please enter your new email here]\n\nReason: `
    );
    Linking.openURL(
      `mailto:contact@boringthinkers.com?subject=${subject}&body=${body}`
    );
    onClose();
  };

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
            {/* Ink header */}
            <View style={styles.modalInkHeader}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Mail size={18} color={ACCENT} />
                <AppText
                  size={16}
                  weight="bold"
                  color="#FFFFFF"
                  style={[, { letterSpacing: 1.5 }]}
                >
                  CHANGE EMAIL
                </AppText>
              </View>

              <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn}>
                <X size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* <View style={styles.modalPerforationRow}>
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
            </View> */}

            <View style={{ padding: 24, gap: 20 }}>
              <View style={{ alignItems: "center", gap: 12 }}>
                <AlertCircle size={48} color={ACCENT} />
                <AppText
                  size={17}
                  weight="600"
                  color={theme.text}
                  style={{ textAlign: "center" }}
                >
                  Email changes must be handled by admin
                </AppText>
                <AppText
                  size={14}
                  color={theme.gray}
                  style={{ textAlign: "center", lineHeight: 20 }}
                >
                  To update your email address, please contact the
                  administrator.{"\n\n"}
                  Your current email will be included in the request.
                </AppText>
              </View>

              <View
                style={{
                  backgroundColor: isDark
                    ? "rgba(255,255,255,0.05)"
                    : "#F7F7F8",
                  padding: 16,
                  borderRadius: RADIUS.md,
                }}
              >
                <AppText
                  size={13}
                  weight="600"
                  color={theme.gray}
                  style={styles.monoText}
                >
                  CURRENT EMAIL
                </AppText>
                <AppText
                  size={15}
                  weight="600"
                  color={theme.text}
                  style={{ marginTop: 4 }}
                >
                  {currentEmail || "No email set"}
                </AppText>
              </View>

              <TouchableOpacity
                onPress={handleContactAdmin}
                style={[
                  styles.saveButton,
                  { backgroundColor: ACCENT, marginTop: 8 },
                ]}
              >
                <AppText
                  size={15}
                  weight="medium"
                  color="#FFFFFF"
                  style={{ fontFamily: BODY_FONT }}
                >
                  Send a Support Mail
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity onPress={onClose} style={styles.cancelButton}>
                <AppText
                  size={15}
                  weight="600"
                  color={theme.text}
                  style={{ fontFamily: BODY_FONT }}
                >
                  Cancel
                </AppText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ────────────────────────────────────────────────
// Main Email Settings Page
// ────────────────────────────────────────────────
export default function EmailSettingsPage() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch<AppDispatch>();
  const [profile, setProfile] = useState<any>(null);
  const [showContactModal, setShowContactModal] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const currentEmail = profile?.email || "";

  const goBack = () => router.back();
  useEffect(() => {
    const fetchData = async () => {
      setLoadingProfile(true);

      try {
        const profileRes = await dispatch(getUserProfile() as any).unwrap();
        setProfile(profileRes);
      } catch (error) {
        console.error("Failed to fetch data:", error);
      } finally {
        setLoadingProfile(false);
      }
    };

    fetchData();
  }, [dispatch]);

  const handleRequestChange = () => {
    if (!currentEmail) {
      // Optional: show a prompt if no email
      return;
    }
    setShowContactModal(true);
  };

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

      {/* Header */}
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
            <Image
              source={
                profile?.avatarUrl ? { uri: profile.avatarUrl } : DEFAULT_AVATAR
              }
              style={styles.avatarImg}
            />
          </View>

          <View style={{ marginLeft: 14, flex: 1 }}>
            <AppText size={19} weight="bold" color="#FFFFFF">
              Email Settings
            </AppText>
            <AppText
              size={12.5}
              color="rgba(255,255,255,0.6)"
              style={styles.monoText}
            >
              Manage your account email
            </AppText>
          </View>
        </View>
      </View>

      <View style={styles.perforationRow}>
        {Array.from({ length: 16 }).map((_, i) => (
          <View key={i} style={[styles.perfHole, { marginTop: 11 }]} />
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.body}>
          <SectionCard title="CURRENT EMAIL">
            <View style={{ padding: 16 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <View style={styles.menuIconWrap}>
                  <Mail size={20} color={ACCENT} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText size={15} weight="medium" color={theme.text}>
                    {currentEmail || "No email configured"}
                  </AppText>
                  <AppText size={12} color={theme.gray}>
                    This is the email linked to your account
                  </AppText>
                </View>
              </View>
            </View>
          </SectionCard>

          <SectionCard title="EMAIL CHANGE">
            <MenuItem
              icon={<Edit3 size={18} color="#ff0000" />}
              label="Request Email Change"
              description="Contact admin to update your email"
              isLast
              onPress={handleRequestChange}
            />
          </SectionCard>

          <View style={{ paddingHorizontal: 18, marginTop: 20 }}>
            <AppText
              size={12}
              color={theme.gray}
              style={{ textAlign: "center", lineHeight: 18 }}
            >
              For security reasons, email address changes are processed manually
              by our admin team.
            </AppText>
          </View>
        </View>
      </ScrollView>

      <ContactAdminModal
        visible={showContactModal}
        onClose={() => setShowContactModal(false)}
        currentEmail={currentEmail}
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
  identityRow: { flexDirection: "row", alignItems: "center", marginTop: 48 },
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
  perforationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    height: 14,
    marginTop: -7,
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
  sectionCard: { borderRadius: RADIUS.lg, borderWidth: 1, overflow: "hidden" },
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
    backgroundColor: "#ff000010",
  },

  // Modal Styles (same as profile)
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

  cancelButton: {
    paddingVertical: 16,
    paddingHorizontal: 22,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.16)",
    backgroundColor: "rgba(255,255,255,0.04)",
    alignItems: "center",
    justifyContent: "center",
  },
  saveButton: {
    paddingVertical: 16,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
