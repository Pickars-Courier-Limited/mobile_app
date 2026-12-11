import { FadeInUp } from "@/theme/animations";
/**
 * Checkout: fare breakdown → optional voucher → optional Pickars Coins → pay.
 *
 * The server computes every amount (/api/v1/checkout). If coins/voucher cover
 * the whole fare the ride is paid at once; otherwise only the remainder goes
 * to Paystack. Coins and the voucher are held while Paystack is open and given
 * back if the payment fails or the user closes the sheet.
 */
import { getAuthToken } from "@/services/storage/authStorage";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Lock,
  TicketPercent,
  Wallet,
  X,
} from "lucide-react-native";

import { BaseUrl } from "@/config/env";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { KeyboardSafe } from "@/components/layout/KeyboardSafe";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import {
  Card,
  Field,
  PillButton,
  ScreenHeader,
  Toggle,
  ngn,
} from "@/components/ui/kit";
import { checkoutApi, type Quote } from "@/services/api/rewards.api";
import { getErrorMessage } from "@/services/api/errors";
import { useAppDispatch } from "@/store/hooks";
import { patchUserProfile } from "@/store/slices/user";
import { getUserProfile } from "@/store/slices/user/user.thunks";

type Pending = { intentId: string; reference: string; url: string };
/** Shown after a successful payment, before the receipt. */
type PaidSummary = { ride: any; walletApplied: number; cardPaid: number; balanceBefore: number; balanceAfter: number };

export default function PaymentPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { theme, isDark } = useTheme();
  const { rideRouteID } = useLocalSearchParams<{ rideRouteID?: string }>();
  // Only a real ride id; amounts always come from the server quote, never params.
  const rideId = /^[a-f0-9]{24}$/i.test(String(rideRouteID || ""))
    ? String(rideRouteID)
    : "";

  const [quote, setQuote] = useState<Quote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(true);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [useWallet, setUseWallet] = useState(false);
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherCode, setVoucherCode] = useState<string | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const [paying, setPaying] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const handled = useRef(false);
  const [paid, setPaid] = useState<PaidSummary | null>(null);
  // Quote the payment was started with (amounts for the confirmation screen).
  const startedQuote = useRef<Quote | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  pendingRef.current = pending;

  // ───────── quote ─────────
  const loadQuote = useCallback(
    async (wallet: boolean, code: string | null) => {
      if (!rideId) {
        setQuoteError("We couldn't find this ride. Go back and try again.");
        setLoadingQuote(false);
        return null;
      }
      setQuoteError(null);
      try {
        const q = await checkoutApi.quote(rideId, wallet, code);
        setQuote(q);
        dispatch(patchUserProfile({ walletBalance: q.walletBalance }));
        return q;
      } catch (e) {
        setQuoteError(
          getErrorMessage(e, "Couldn't load the price. Check your connection."),
        );
        return null;
      } finally {
        setLoadingQuote(false);
      }
    },
    [rideId, dispatch],
  );

  useEffect(() => {
    loadQuote(false, null).then((q) => {
      // Default the toggle on when the user has coins.
      if (q && q.walletBalance > 0) {
        setUseWallet(true);
        loadQuote(true, null);
      }
    });
  }, [loadQuote]);

  // If the screen goes away mid-payment, give the held coins/voucher back.
  useEffect(
    () => () => {
      const p = pendingRef.current;
      if (p && !handled.current)
        checkoutApi.cancel(p.intentId).catch(() => undefined);
    },
    [],
  );

  const onToggleWallet = (v: boolean) => {
    setUseWallet(v);
    loadQuote(v, voucherCode);
  };

  const applyVoucher = async () => {
    const code = voucherInput.trim().toUpperCase();
    if (!code) return;
    setApplying(true);
    setVoucherError(null);
    const q = await loadQuote(useWallet, code);
    setApplying(false);
    if (!q) return;
    if (q.voucherError) {
      setVoucherError(q.voucherError.message);
      setVoucherCode(null);
      loadQuote(useWallet, null);
    } else {
      setVoucherCode(code);
      setVoucherOpen(false);
    }
  };

  const removeVoucher = () => {
    setVoucherCode(null);
    setVoucherInput("");
    loadQuote(useWallet, null);
  };

  /** Payment done: show the confirmation with the remaining wallet balance, refresh it app-wide. */
  const showPaid = (ride: any, breakdown?: { walletApplied?: number; payable?: number }) => {
    handled.current = true;
    const q0 = startedQuote.current ?? quote;
    const walletApplied = breakdown?.walletApplied ?? q0?.walletApplied ?? 0;
    const before = q0?.walletBalance ?? 0;
    const after = Math.max(0, before - walletApplied);
    dispatch(patchUserProfile({ walletBalance: after }));
    dispatch(getUserProfile() as any); // exact balance from the server everywhere in the app
    setPaid({ ride, walletApplied, cardPaid: breakdown?.payable ?? q0?.payable ?? 0, balanceBefore: before, balanceAfter: after });
  };

  const goToReceipt = (ride: any) => {
    handled.current = true;
    router.replace({
      pathname: "/(book)/receipt",
      params: { rideData: JSON.stringify(ride) },
    });
  };

  // ───────── pay ─────────
  const pay = async () => {
    if (!quote || paying) return;
    setPaying(true);
    setProblem(null);
    handled.current = false;
    startedQuote.current = quote;
    try {
      const r = await checkoutApi.start(rideId, useWallet, voucherCode);
      if (r.status === "paid") {
        showPaid(r.updatedRide, { walletApplied: r.breakdown.walletApplied, payable: 0 });
        return;
      }
      startedQuote.current = { ...quote, ...r.breakdown };
      setPending({
        intentId: r.intentId,
        reference: r.reference,
        url: r.checkout_url,
      });
    } catch (e) {
      setProblem(
        getErrorMessage(e, "Couldn't start the payment. Please try again."),
      );
      loadQuote(useWallet, voucherCode);
    } finally {
      setPaying(false);
    }
  };

  const verify = async (p: Pending) => {
    setVerifying(true);
    try {
      const token = await getAuthToken().catch(() => null);
      const res = await fetch(
        `${BaseUrl}/api/payment/verify-payment/${rideId}?trxref=${p.reference}&reference=${p.reference}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      const data = await res.json().catch(() => ({}));
      if (data?.success && data?.updatedRide) {
        setPending(null);
        showPaid(data.updatedRide);
        return;
      }
      if (data?.pending) {
        handled.current = true; // keep the hold; the server confirms when the bank does
        setPending(null);
        setProblem(
          "Your payment is still processing. We'll notify you as soon as it's confirmed — you won't be charged twice.",
        );
        return;
      }
      setPending(null);
      setProblem(
        data?.message ||
          "The payment didn't go through. Your coins and voucher have been returned.",
      );
      loadQuote(useWallet, voucherCode);
    } catch {
      setPending(null);
      setProblem(
        "We couldn't confirm the payment. If you were charged, it will show on your ride shortly.",
      );
    } finally {
      setVerifying(false);
    }
  };

  const onWebNav = (nav: { url: string }) => {
    if (!pending || verifying) return;
    if (
      nav.url.includes("verify-payment") ||
      nav.url.includes("paystack.co/close") ||
      nav.url.includes("/close")
    ) {
      verify(pending);
    }
  };

  const closeSheet = async () => {
    setConfirmClose(false);
    const p = pending;
    if (!p) return;
    setVerifying(true);
    try {
      const r = await checkoutApi.cancel(p.intentId);
      handled.current = true;
      setPending(null);
      if (r.status === "paid" && r.ride) return showPaid(r.ride);
      if (r.status === "processing") {
        setProblem(r.message || "Your payment is still processing.");
        return;
      }
      loadQuote(useWallet, voucherCode);
    } catch {
      setPending(null);
    } finally {
      setVerifying(false);
    }
  };

  // ───────── UI ─────────
  const q = quote;
  const balance = q?.walletBalance ?? 0;
  const payable = q?.payable ?? 0;
  const coversAll = !!q && payable === 0;
  const amountDue = q ? Math.max(0, q.fare - q.voucherDiscount) : 0;
  const walletOn = useWallet && balance > 0;
  const balanceAfter = q ? Math.max(0, balance - q.walletApplied) : 0;
  const payLabel = !q
    ? "Pay"
    : coversAll
      ? q.walletApplied > 0
        ? "Pay with Pickars Coins"
        : "Confirm free ride"
      : `Pay ${ngn(payable)}`;

  return (
    <View style={[s.screen, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Checkout" />
      <KeyboardSafe>
        <ScrollView
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
        >
          {paid ? (
            <FadeInUp style={[s.hero, { backgroundColor: theme.surface, borderColor: theme.border, alignItems: "center", marginTop: 12 }]}>
              <View style={[s.successIcon, { backgroundColor: theme.successSoft }]}>
                <CheckCircle2 size={30} color={theme.success} />
              </View>
              <AppText size={20} weight="bold" color={theme.text} style={{ marginTop: 12 }}>
                Payment successful
              </AppText>
              <AppText size={13} color={theme.textSecondary} style={{ marginTop: 4, textAlign: "center" }}>
                Your delivery is paid.
              </AppText>
              <View style={{ alignSelf: "stretch", marginTop: 18 }}>
                {paid.walletApplied > 0 && <Line label="Paid from wallet" value={ngn(paid.walletApplied)} />}
                {paid.cardPaid > 0 && <Line label="Paid by card (Paystack)" value={ngn(paid.cardPaid)} />}
                {(paid.walletApplied > 0 || paid.balanceBefore > 0) && (
                  <>
                    <View style={[s.divider, { backgroundColor: theme.border }]} />
                    <Line label="Remaining wallet balance" value={ngn(paid.balanceAfter)} strong />
                  </>
                )}
              </View>
              <PillButton title="View receipt" onPress={() => goToReceipt(paid.ride)} style={{ marginTop: 20, alignSelf: "stretch" }} />
            </FadeInUp>
          ) : loadingQuote && !q ? (
            <View style={{ paddingTop: 60, alignItems: "center" }}>
              <ActivityIndicator color={theme.primary} />
              <AppText size={14} color={theme.muted} style={{ marginTop: 12 }}>
                Getting your price…
              </AppText>
            </View>
          ) : quoteError && !q ? (
            <Card style={{ alignItems: "center", paddingVertical: 28 }}>
              <AppText size={16} weight="semibold" color={theme.text}>
                Something went wrong
              </AppText>
              <AppText
                size={13}
                color={theme.muted}
                style={{ marginTop: 6, textAlign: "center" }}
              >
                {quoteError}
              </AppText>
              <PillButton
                title="Try again"
                onPress={() => (
                  setLoadingQuote(true),
                  loadQuote(useWallet, voucherCode)
                )}
                style={{ marginTop: 18, alignSelf: "stretch" }}
              />
            </Card>
          ) : q ? (
            <>
              {/* amount hero */}
              <FadeInUp
                style={[
                  s.hero,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <AppText size={13} color={theme.textSecondary}>
                  {coversAll ? "Nothing to pay by card" : "You'll pay"}
                </AppText>
                <AppText
                  size={38}
                  weight="bold"
                  color={theme.text}
                  style={{ marginTop: 4, letterSpacing: -1 }}
                >
                  {ngn(payable)}
                </AppText>
                {(q.voucherDiscount > 0 || q.walletApplied > 0) && (
                  <AppText
                    size={13}
                    color={theme.textSecondary}
                    style={{ marginTop: 4 }}
                  >
                    You're saving {ngn(q.voucherDiscount + q.walletApplied)} on
                    a {ngn(q.fare)} ride
                  </AppText>
                )}
              </FadeInUp>

              {/* wallet */}
              <Card
                style={{
                  marginTop: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: theme.surface,
                }}
              >
                <View
                  style={[s.iconBubble, { backgroundColor: theme.successSoft }]}
                >
                  <Wallet size={18} color={theme.success} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <AppText size={15} weight="medium" color={theme.text}>
                    Use wallet balance
                  </AppText>
                  <AppText
                    size={12.5}
                    color={theme.muted}
                    style={{ marginTop: 2 }}
                  >
                    {balance > 0
                      ? `${ngn(balance)} Pickars Coins available`
                      : "Earn ₦100 on every completed delivery"}
                  </AppText>
                </View>
                <Toggle
                  value={useWallet && balance > 0}
                  onValueChange={onToggleWallet}
                  disabled={balance <= 0 || loadingQuote}
                />
              </Card>

              {/* wallet preview — before paying */}
              {walletOn && (
                <Card style={{ marginTop: 12, backgroundColor: theme.surface }}>
                  <AppText size={12} weight="semibold" color={theme.muted} style={s.eyebrow}>
                    WALLET PREVIEW
                  </AppText>
                  <Line label="Current wallet balance" value={ngn(balance)} />
                  <Line label="Amount to be deducted" value={`−${ngn(q.walletApplied)}`} />
                  <View style={[s.divider, { backgroundColor: theme.border }]} />
                  <Line label="New balance after payment" value={ngn(balanceAfter)} strong />
                  {payable > 0 ? (
                    <View style={[s.note, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
                      <AppText size={12.5} color={theme.text}>
                        {balance < amountDue
                          ? `Your wallet is ${ngn(amountDue - balance)} short of the ${ngn(amountDue)} due.`
                          : "Part of this fare is paid by card."}
                      </AppText>
                      <AppText size={12.5} color={theme.textSecondary} style={{ marginTop: 4 }}>
                        Split: {ngn(q.walletApplied)} from wallet + {ngn(payable)} by card (Paystack).
                      </AppText>
                    </View>
                  ) : (
                    <AppText size={12} color={theme.textSecondary} style={{ marginTop: 6 }}>
                      Your wallet covers the full amount — nothing is charged to a card.
                    </AppText>
                  )}
                </Card>
              )}

              {/* voucher */}
              <Card style={{ marginTop: 12, backgroundColor: theme.surface }}>
                {voucherCode ? (
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View
                      style={[
                        s.iconBubble,
                        { backgroundColor: theme.primarySoft },
                      ]}
                    >
                      <TicketPercent size={18} color={theme.primary} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <AppText size={15} weight="semibold" color={theme.text}>
                        {voucherCode}
                      </AppText>
                      <AppText
                        size={12.5}
                        color={theme.success}
                        style={{ marginTop: 2 }}
                      >
                        −{ngn(q.voucherDiscount)} applied
                      </AppText>
                    </View>
                    <Pressable
                      onPress={removeVoucher}
                      hitSlop={10}
                      accessibilityLabel="Remove voucher"
                      style={[
                        s.removeBtn,
                        { backgroundColor: theme.surfaceAlt },
                      ]}
                    >
                      <X size={14} color={theme.text} />
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <Pressable
                      onPress={() => setVoucherOpen((o) => !o)}
                      style={{ flexDirection: "row", alignItems: "center" }}
                      accessibilityRole="button"
                    >
                      <View
                        style={[
                          s.iconBubble,
                          { backgroundColor: theme.primarySoft },
                        ]}
                      >
                        <TicketPercent size={18} color={theme.primary} />
                      </View>
                      <AppText
                        size={15}
                        weight="medium"
                        color={theme.text}
                        style={{ flex: 1, marginLeft: 12 }}
                      >
                        Have a voucher code?
                      </AppText>
                      <ChevronDown
                        size={18}
                        color={theme.muted}
                        style={{
                          transform: [
                            { rotate: voucherOpen ? "180deg" : "0deg" },
                          ],
                        }}
                      />
                    </Pressable>
                    {voucherOpen && (
                      <View style={{ marginTop: 14 }}>
                        <View
                          style={{
                            flexDirection: "row",
                            gap: 10,
                            alignItems: "flex-start",
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Field
                              value={voucherInput}
                              onChangeText={(t) => {
                                setVoucherInput(t.toUpperCase());
                                setVoucherError(null);
                              }}
                              placeholder="e.g. PICKARS500"
                              autoCapitalize="characters"
                              autoCorrect={false}
                              returnKeyType="done"
                              onSubmitEditing={applyVoucher}
                              error={voucherError}
                              style={{ letterSpacing: 1.5 }}
                            />
                          </View>
                          <PillButton
                            title="Apply"
                            variant="inverse"
                            onPress={applyVoucher}
                            loading={applying}
                            disabled={!voucherInput.trim()}
                            style={{ paddingHorizontal: 18 }}
                          />
                        </View>
                      </View>
                    )}
                  </>
                )}
              </Card>

              {/* breakdown */}
              <Card style={{ marginTop: 12 }}>
                <AppText size={12} weight="semibold" color={theme.muted} style={s.eyebrow}>
                  PAYMENT BREAKDOWN
                </AppText>
                <Line label="Delivery fare" value={ngn(q.fare)} />
                {q.voucherDiscount > 0 && (
                  <Line
                    label={`Voucher (${q.voucherCode || voucherCode})`}
                    value={`−${ngn(q.voucherDiscount)}`}
                    positive
                  />
                )}
                <View style={[s.divider, { backgroundColor: theme.border }]} />
                <Line label="Amount due" value={ngn(amountDue)} strong />
                {q.walletApplied > 0 && (
                  <Line
                    label="Paid from wallet (Pickars Coins)"
                    value={`−${ngn(q.walletApplied)}`}
                    positive
                  />
                )}
                <View style={[s.divider, { backgroundColor: theme.border }]} />
                <Line
                  label={coversAll ? "To pay by card" : "To pay by card (Paystack)"}
                  value={ngn(payable)}
                  strong
                />
                {useWallet &&
                  q.walletApplied > 0 &&
                  q.walletApplied <
                    Math.min(balance, q.fare - q.voucherDiscount) && (
                    <AppText
                      size={11.5}
                      color={theme.muted}
                      style={{ marginTop: 8 }}
                    >
                      Card payments must be at least {ngn(q.paystackMinimum)},
                      so a little less of your coins was used.
                    </AppText>
                  )}
              </Card>

              {/* how you'll pay */}
              <Card style={{ marginTop: 12, backgroundColor: theme.surface }}>
                <AppText size={12} weight="semibold" color={theme.muted} style={s.eyebrow}>
                  HOW YOU'LL PAY
                </AppText>
                <View style={s.optionRow}>
                  <View style={[s.optionIcon, { backgroundColor: theme.successSoft }]}>
                    <Wallet size={16} color={theme.success} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText size={14} weight="medium" color={theme.text}>
                      Wallet (Pickars Coins){q.walletApplied > 0 ? ` · ${ngn(q.walletApplied)}` : ""}
                    </AppText>
                    <AppText size={12} color={theme.textSecondary} style={{ marginTop: 2 }}>
                      Paid instantly from your balance — no card needed.{" "}
                      {walletOn ? "" : balance > 0 ? "Turn on “Use wallet balance” to use it." : "You have no coins yet."}
                    </AppText>
                  </View>
                </View>
                <View style={s.optionRow}>
                  <View style={[s.optionIcon, { backgroundColor: theme.primarySoft }]}>
                    <CreditCard size={16} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText size={14} weight="medium" color={theme.text}>
                      Card / transfer / USSD (Paystack){payable > 0 ? ` · ${ngn(payable)}` : ""}
                    </AppText>
                    <AppText size={12} color={theme.textSecondary} style={{ marginTop: 2 }}>
                      {payable > 0
                        ? "Opens Paystack's secure checkout. Pickars never sees your card details."
                        : "Not needed for this payment."}
                    </AppText>
                  </View>
                </View>
              </Card>

              {!!problem && (
                <Card style={{ marginTop: 12, borderColor: theme.primary }}>
                  <AppText size={13} color={theme.text}>
                    {problem}
                  </AppText>
                </Card>
              )}

              <View style={s.secure}>
                <Lock size={13} color={theme.muted} />
                <AppText
                  size={12}
                  color={theme.muted}
                  style={{ marginLeft: 6 }}
                >
                  {coversAll
                    ? "Paid instantly from your wallet"
                    : "Card, bank transfer and USSD via Paystack"}
                </AppText>
              </View>
            </>
          ) : null}
        </ScrollView>

        {!!q && !paid && (
          <View
            style={[
              s.footer,
              {
                borderTopColor: theme.border,
                backgroundColor: theme.background,
              },
            ]}
          >
            <PillButton
              title={payLabel}
              onPress={pay}
              loading={paying || (loadingQuote && !!q)}
              icon={
                coversAll ? (
                  <CheckCircle2 size={18} color={theme.onPrimary} />
                ) : undefined
              }
            />
          </View>
        )}
      </KeyboardSafe>

      {/* Paystack */}
      <Modal
        visible={!!pending}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setConfirmClose(true)}
      >
        <SafeAreaView
          style={{ flex: 1, backgroundColor: theme.background }}
          edges={["top", "bottom"]}
        >
          <View style={[s.webHeader, { borderBottomColor: theme.border }]}>
            <Pressable
              onPress={() => setConfirmClose(true)}
              hitSlop={10}
              accessibilityLabel="Close payment"
              style={[
                s.removeBtn,
                {
                  backgroundColor: theme.surfaceAlt,
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                },
              ]}
            >
              <X size={16} color={theme.text} />
            </Pressable>
            <AppText
              size={16}
              weight="medium"
              color={theme.text}
              style={{ flex: 1, textAlign: "center" }}
            >
              Pay {ngn(payable)}
            </AppText>
            <View style={{ width: 34 }} />
          </View>
          {!!pending && (
            <WebView
              source={{ uri: pending.url }}
              onNavigationStateChange={onWebNav}
              startInLoadingState
              renderLoading={() => (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    s.center,
                    { backgroundColor: theme.background },
                  ]}
                >
                  <ActivityIndicator color={theme.primary} />
                  <AppText
                    size={13}
                    color={theme.muted}
                    style={{ marginTop: 10 }}
                  >
                    Opening secure checkout…
                  </AppText>
                </View>
              )}
            />
          )}
          {verifying && (
            <View
              style={[
                StyleSheet.absoluteFill,
                s.center,
                { backgroundColor: theme.overlay },
              ]}
            >
              <ActivityIndicator color="#FFFFFF" />
              <AppText size={14} color="#FFFFFF" style={{ marginTop: 10 }}>
                Confirming your payment…
              </AppText>
            </View>
          )}
          <BottomPrompt
            visible={confirmClose}
            onRequestClose={() => setConfirmClose(false)}
            eyebrow="PAYMENT"
            title="Cancel this payment?"
            message="Any Pickars Coins or voucher you applied will be returned."
            confirmLabel="Cancel payment"
            cancelLabel="Keep paying"
            danger
            onConfirm={closeSheet}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function Line({
  label,
  value,
  strong,
  positive,
}: {
  label: string;
  value: string;
  strong?: boolean;
  positive?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <View style={s.line}>
      <AppText
        size={strong ? 15 : 14}
        weight={strong ? "semibold" : "regular"}
        color={strong ? theme.text : theme.muted}
        style={{ flex: 1 }}
      >
        {label}
      </AppText>
      <AppText
        size={strong ? 16 : 14}
        weight={strong ? "bold" : "medium"}
        color={positive ? theme.success : theme.text}
      >
        {value}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 24 },
  hero: {
    borderRadius: 24,
    padding: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  removeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  line: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 8 },
  secure: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  webHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  center: { alignItems: "center", justifyContent: "center" },
  eyebrow: { letterSpacing: 1.1, marginBottom: 6 },
  note: { marginTop: 10, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  optionRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 8 },
  optionIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  successIcon: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
});
