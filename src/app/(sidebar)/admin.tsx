/**
 * Admin screen (sidebar → Admin). Only reachable for admin emails:
 *   - Bonuses & Rewards (users, Pickars Coins top-ups)
 *   - Vouchers (create / batch / share / send / deactivate)
 *   - Devices (OS split, app versions, outdated installs)
 *   - Dispatch, pickup-photo, Delivery-PIN bypass and WhatsApp-booking switches, in-app call switches and the push panel
 * The app hides what you can't use; the server re-checks every admin call.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bike, Coins, Megaphone, Smartphone, TicketPercent, Users } from "lucide-react-native";
import { KeyboardSafe } from "@/components/layout/KeyboardSafe";
import { useAppDispatch } from "@/store/hooks";
import { getUserProfile } from "@/store/slices/user";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { ScreenHeader, ScrollTabs } from "@/components/ui/kit";
import { InAppCallToggles } from "@/components/admin/InAppCallToggles";
import { WhatsAppBookingToggle } from "@/components/admin/WhatsAppBookingToggle";
import { DispatcherToggle } from "@/components/admin/DispatcherToggle";
import { PickupPhotoToggle } from "@/components/admin/PickupPhotoToggle";
import { RidersPanel, CustomersPanel } from "@/components/admin/PeoplePanel";
import { ServerInfoCard } from "@/components/admin/ServerInfoCard";
import { WhatsAppLinkCard } from "@/components/admin/WhatsAppLinkCard";
import { DriverRatingsToggle } from "@/components/admin/DriverRatingsToggle";
import { DeliveryPinBypassToggle } from "@/components/admin/DeliveryPinBypassToggle";
import { SurgePricingToggle } from "@/components/admin/SurgePricingToggle";
import { DeviceAnalyticsPanel } from "@/components/admin/DeviceAnalyticsPanel";
import { AdminPushPanel } from "@/components/admin/AdminPushPanel";
import { BonusesPanel } from "@/components/admin/BonusesPanel";
import { VouchersPanel } from "@/components/admin/VouchersPanel";
import { isCallToggleAdmin, isPushAdmin } from "@/config/admins";
import httpClient from "@/services/api/httpClient";

type Tab = "bonuses" | "vouchers" | "devices" | "riders" | "customers" | "push";

export default function AdminScreen() {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [serverAdmin, setServerAdmin] = useState<boolean | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("bonuses");

  useEffect(() => {
    dispatch(getUserProfile() as any)
      .unwrap()
      .then((p: any) => setEmail(p?.email ?? null))
      .catch(() => setEmail(null));
    // Backend confirmation — rewards tools only show if the server agrees.
    httpClient
      .get("/api/v1/admin-app/me")
      .then(() => setServerAdmin(true))
      .catch(() => setServerAdmin(false));
  }, [dispatch]);

  const canCalls = isCallToggleAdmin(email);
  const canPush = isPushAdmin(email);
  const canRewards = canPush && serverAdmin === true;
  const loading = email === undefined || serverAdmin === undefined;

  useEffect(() => {
    if (!loading && !canRewards && (canCalls || canPush)) setTab("push");
  }, [loading, canRewards, canCalls, canPush]);

  const ic = (Icon: any, key: Tab) => <Icon size={15} color={tab === key ? theme.text : theme.muted} />;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Admin" />
      <KeyboardSafe>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}>
          {loading ? (
            <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
          ) : !canCalls && !canPush ? (
            <AppText size={14} color={theme.muted} style={{ marginTop: 40, textAlign: "center" }}>
              This account doesn't have admin access.
            </AppText>
          ) : (
            <>
              {(canRewards || canCalls) && (
                <View style={{ marginHorizontal: -16, marginTop: -8, marginBottom: 8 }}>
                  <ScrollTabs
                    options={[
                      ...(canCalls
                        ? [
                            { key: "riders" as Tab, label: "Riders", icon: ic(Bike, "riders") },
                            { key: "customers" as Tab, label: "Customers", icon: ic(Users, "customers") },
                          ]
                        : []),
                      ...(canRewards
                        ? [
                            { key: "bonuses" as Tab, label: "Bonuses", icon: ic(Coins, "bonuses") },
                            { key: "vouchers" as Tab, label: "Vouchers", icon: ic(TicketPercent, "vouchers") },
                            { key: "devices" as Tab, label: "Devices", icon: ic(Smartphone, "devices") },
                          ]
                        : []),
                      { key: "push" as Tab, label: "Push & Settings", icon: ic(Megaphone, "push") },
                    ]}
                    value={tab}
                    onChange={setTab}
                  />
                </View>
              )}
              {canCalls && tab === "riders" && <RidersPanel />}
              {canCalls && tab === "customers" && <CustomersPanel />}
              {canRewards && tab === "bonuses" && <BonusesPanel />}
              {canRewards && tab === "vouchers" && <VouchersPanel />}
              {canRewards && tab === "devices" && <DeviceAnalyticsPanel />}
              {tab === "push" && (
                <>
                  {canCalls && <ServerInfoCard />}
                  {canCalls && <WhatsAppLinkCard />}
                  {canCalls && <DispatcherToggle />}
                  {canCalls && <PickupPhotoToggle />}
                  {canCalls && <SurgePricingToggle />}
                  {canCalls && <DeliveryPinBypassToggle />}
                  {canCalls && <DriverRatingsToggle />}
                  {canCalls && <WhatsAppBookingToggle />}
                  {canCalls && <InAppCallToggles />}
                  {canPush && <AdminPushPanel />}
                </>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardSafe>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
