/**
 * Change the registered email address or phone number.
 * Step 1: enter the new value → we send a 6-digit code TO THE NEW address/number.
 * Step 2: enter the code → only then does the account change.
 */
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CheckCircle2, Mail, Phone, ShieldCheck } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { KeyboardSafe } from "@/components/layout/KeyboardSafe";
import { Card, Field, PillButton, ScreenHeader } from "@/components/ui/kit";
import { useAppSelector } from "@/store/hooks";
import { selectUserProfile } from "@/store/slices/user";
import { useApplyProfile } from "@/hooks/profile/useApplyProfile";
import { accountApi } from "@/services/api/rewards.api";
import { getErrorMessage } from "@/services/api/errors";

type Kind = "email" | "phone";
type Step = "enter" | "code" | "done";
const RESEND_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function ChangeContactScreen() {
  const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
  const kind: Kind = kindParam === "phone" ? "phone" : "email";
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const applyProfile = useApplyProfile();
  const profile = useAppSelector(selectUserProfile);

  const [step, setStep] = useState<Step>("enter");
  const [value, setValue] = useState("");
  const [countryCode, setCountryCode] = useState(
    profile?.countryCode || "+234",
  );
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<any>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const current =
    kind === "email"
      ? profile?.email || "Not set"
      : `${profile?.countryCode || ""} ${profile?.phoneNumber || ""}`.trim();
  const cleanPhone = value.replace(/[^\d]/g, "");
  const valid =
    kind === "email"
      ? EMAIL_RE.test(value.trim())
      : cleanPhone.length >= 7 && cleanPhone.length <= 15;

  const request = async () => {
    setError(null);
    if (!valid) {
      setError(
        kind === "email"
          ? "Enter a valid email address."
          : "Enter a valid phone number.",
      );
      return;
    }
    setBusy(true);
    try {
      const r =
        kind === "email"
          ? await accountApi.requestEmailChange(value.trim().toLowerCase())
          : await accountApi.requestPhoneChange(
              cleanPhone,
              countryCode.startsWith("+") ? countryCode : `+${countryCode}`,
            );
      setSentTo(r.sentTo);
      setStep("code");
      setCode("");
      setCooldown(RESEND_SECONDS);
      setTimeout(() => codeRef.current?.focus(), 300);
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't send the code. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (c = code) => {
    if (c.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const user =
        kind === "email"
          ? await accountApi.verifyEmailChange(c)
          : await accountApi.verifyPhoneChange(c);
      setStep("done");
      // Show the new value everywhere right away, then confirm with a refetch.
      await applyProfile({
        email: user.email ?? undefined,
        phoneNumber: user.phoneNumber,
        countryCode: user.countryCode,
      });
    } catch (e) {
      setError(
        getErrorMessage(e, "That code didn't work. Check it and try again."),
      );
    } finally {
      setBusy(false);
    }
  };

  const title = kind === "email" ? "Change email" : "Change phone number";
  const Icon = kind === "email" ? Mail : Phone;

  return (
    <View
      style={[
        s.screen,
        { backgroundColor: isDark ? theme.background : theme.surface },
      ]}
    >
      <ScreenHeader title={title} />
      <KeyboardSafe>
        <ScrollView
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
        >
          {/* progress */}
          <View style={s.steps}>
            {(["enter", "code", "done"] as Step[]).map((st, i) => {
              const reached = ["enter", "code", "done"].indexOf(step) >= i;
              return (
                <View
                  key={st}
                  style={[
                    s.stepBar,
                    {
                      backgroundColor: reached
                        ? theme.primary
                        : theme.surfaceAlt,
                    },
                  ]}
                />
              );
            })}
          </View>

          {step === "enter" && (
            <>
              <Card style={{ marginBottom: 20 }} isDark={isDark}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View
                    style={[
                      s.iconBubble,
                      { backgroundColor: theme.primarySoft },
                    ]}
                  >
                    <Icon size={18} color={theme.primary} />
                  </View>
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <AppText size={12} color={theme.muted}>
                      Current {kind === "email" ? "email" : "number"}
                    </AppText>
                    <AppText
                      size={15}
                      weight="medium"
                      color={theme.text}
                      numberOfLines={1}
                    >
                      {current}
                    </AppText>
                  </View>
                </View>
              </Card>

              <AppText size={22} weight="semibold" color={theme.text}>
                {kind === "email"
                  ? "What's your new email?"
                  : "What's your new number?"}
              </AppText>
              <AppText
                size={14}
                color={theme.muted}
                style={{ marginTop: 6, marginBottom: 20 }}
              >
                We'll send a 6-digit code to the new{" "}
                {kind === "email" ? "email address" : "number by SMS"} to
                confirm it's yours. Nothing changes until you enter that code.
              </AppText>

              {kind === "email" ? (
                <Field
                  label="New email address"
                  value={value}
                  onChangeText={(t) => {
                    setValue(t);
                    setError(null);
                  }}
                  placeholder="name@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="send"
                  onSubmitEditing={request}
                  error={error}
                />
              ) : (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ width: 96 }}>
                    <Field
                      label="Code"
                      value={countryCode}
                      onChangeText={setCountryCode}
                      keyboardType="phone-pad"
                      maxLength={5}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="New phone number"
                      value={value}
                      onChangeText={(t) => {
                        setValue(t);
                        setError(null);
                      }}
                      placeholder="803 123 4567"
                      keyboardType="phone-pad"
                      textContentType="telephoneNumber"
                      autoComplete="tel"
                      maxLength={16}
                      returnKeyType="send"
                      onSubmitEditing={request}
                      error={error}
                    />
                  </View>
                </View>
              )}

              <PillButton
                title="Send code"
                onPress={request}
                loading={busy}
                disabled={!value.trim()}
                style={{ marginTop: 8 }}
              />
            </>
          )}

          {step === "code" && (
            <>
              <AppText size={22} weight="semibold" color={theme.text}>
                Enter the code
              </AppText>
              <AppText
                size={14}
                color={theme.muted}
                style={{ marginTop: 6, marginBottom: 20 }}
              >
                We sent a 6-digit code to{" "}
                <AppText size={14} weight="medium" color={theme.text}>
                  {sentTo}
                </AppText>
                . It expires in 10 minutes.
              </AppText>

              <Field
                ref={codeRef}
                value={code}
                onChangeText={(t) => {
                  const d = t.replace(/\D/g, "").slice(0, 6);
                  setCode(d);
                  setError(null);
                  if (d.length === 6) verify(d);
                }}
                placeholder="••••••"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                style={{
                  fontSize: 26,
                  letterSpacing: 10,
                  textAlign: "center",
                  fontFamily: "Lufga-SemiBold",
                }}
                error={error}
              />

              <PillButton
                title="Confirm"
                onPress={() => verify()}
                loading={busy}
                disabled={code.length !== 6}
              />
              <PillButton
                title={
                  cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"
                }
                variant="ghost"
                onPress={request}
                disabled={cooldown > 0 || busy}
                style={{ marginTop: 12 }}
              />
              <PillButton
                title={
                  kind === "email"
                    ? "Use a different email"
                    : "Use a different number"
                }
                variant="ghost"
                onPress={() => {
                  setStep("enter");
                  setError(null);
                }}
                style={{ marginTop: 12, borderWidth: 0 }}
              />
            </>
          )}

          {step === "done" && (
            <View style={{ alignItems: "center", paddingTop: 40 }}>
              <View
                style={[s.doneBubble, { backgroundColor: theme.successSoft }]}
              >
                <CheckCircle2 size={42} color={theme.success} />
              </View>
              <AppText
                size={22}
                weight="semibold"
                color={theme.text}
                style={{ marginTop: 20, textAlign: "center" }}
              >
                {kind === "email" ? "Email updated" : "Phone number updated"}
              </AppText>
              <AppText
                size={14}
                color={theme.muted}
                style={{
                  marginTop: 8,
                  textAlign: "center",
                  paddingHorizontal: 20,
                }}
              >
                {kind === "email"
                  ? "Receipts and updates will now go to your new email. We've let your old address know about this change."
                  : "Use your new number the next time you sign in."}
              </AppText>
              <View
                style={[
                  s.secureNote,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <ShieldCheck size={16} color={theme.muted} />
                <AppText
                  size={12}
                  color={theme.muted}
                  style={{ marginLeft: 8, flex: 1 }}
                >
                  Didn't make this change? Contact support@pickars.com right
                  away.
                </AppText>
              </View>
              <PillButton
                title="Done"
                onPress={() => router.back()}
                style={{ alignSelf: "stretch", marginTop: 28 }}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardSafe>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: 20, paddingBottom: 60 },
  steps: { flexDirection: "row", gap: 6, marginBottom: 22 },
  stepBar: { flex: 1, height: 4, borderRadius: 2 },
  iconBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBubble: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  secureNote: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 24,
  },
});
