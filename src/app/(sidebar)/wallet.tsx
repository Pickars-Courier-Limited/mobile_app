import { FadeInUp } from "@/theme/animations";
/** Pickars Coins — non-withdrawable rewards wallet with transaction history. */
import React, { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { ArrowDownLeft, ArrowUpRight, Gift, Info, RotateCcw, Sparkles, Truck } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { Card, ScreenHeader, ngn } from "@/components/ui/kit";
import { walletApi, type WalletTx } from "@/services/api/rewards.api";
import { getErrorMessage } from "@/services/api/errors";
import { useAppDispatch } from "@/store/hooks";
import { patchUserProfile } from "@/store/slices/user";

const TX_META: Record<string, { label: string; Icon: any }> = {
  earned: { label: "Delivery reward", Icon: Truck },
  bonus: { label: "Bonus from Pickars", Icon: Gift },
  spent: { label: "Paid for a ride", Icon: ArrowUpRight },
  refund: { label: "Returned to wallet", Icon: RotateCcw },
  adjustment: { label: "Adjustment", Icon: Sparkles },
};

const when = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " · " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
};

export default function WalletScreen() {
  const { theme, isDark } = useTheme();
  const dispatch = useAppDispatch();
  const [balance, setBalance] = useState<number | null>(null);
  const [reward, setReward] = useState(100);
  const [txs, setTxs] = useState<WalletTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const r = await walletApi.get();
      setBalance(r.balance);
      setReward(r.rewardPerRide);
      setTxs(r.transactions);
      setDone(r.transactions.length < 20);
      dispatch(patchUserProfile({ walletBalance: r.balance }));
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load your wallet."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dispatch]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const loadMore = async () => {
    if (done || loadingMore || !txs.length) return;
    setLoadingMore(true);
    try {
      const more = await walletApi.more(txs[txs.length - 1].createdAt);
      setTxs((p) => [...p, ...more]);
      if (more.length < 20) setDone(true);
    } catch {
      /* keep what we have */
    } finally {
      setLoadingMore(false);
    }
  };

  const header = (
    <View>
      {/* balance card */}
      <FadeInUp style={[s.hero, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={s.heroTop}>
          <AppText size={13} color={theme.textSecondary}>
            Pickars Coins
          </AppText>
          <View style={[s.badge, { backgroundColor: theme.primarySoft }]}>
            <AppText size={11} weight="medium" color={theme.primary}>
              1 coin = ₦1
            </AppText>
          </View>
        </View>
        {balance === null ? (
          <ActivityIndicator color={theme.primary} style={{ alignSelf: "flex-start", marginVertical: 14 }} />
        ) : (
          <AppText size={40} weight="bold" color={theme.text} style={{ marginTop: 6, letterSpacing: -1 }}>
            {ngn(balance)}
          </AppText>
        )}
        <AppText size={13} color={theme.textSecondary} style={{ marginTop: 8 }}>
          Earn {ngn(reward)} on every completed delivery. Turn on “Use wallet balance” at checkout to pay with your coins.
        </AppText>
      </FadeInUp>

      <Card style={{ flexDirection: "row", alignItems: "flex-start", marginTop: 14 }}>
        <Info size={16} color={theme.muted} style={{ marginTop: 2 }} />
        <AppText size={12.5} color={theme.muted} style={{ marginLeft: 10, flex: 1 }}>
          Coins can only be used to pay for Pickars rides. They can't be withdrawn or transferred.
        </AppText>
      </Card>

      <AppText size={13} weight="medium" color={theme.muted} style={{ marginTop: 24, marginBottom: 10, marginLeft: 4 }}>
        History
      </AppText>
      {!!error && (
        <AppText size={13} color={theme.primary} style={{ marginBottom: 10, marginLeft: 4 }}>
          {error}
        </AppText>
      )}
    </View>
  );

  return (
    <View style={[s.screen, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Wallet" />
      <FlatList
        data={txs}
        keyExtractor={(t) => t._id}
        ListHeaderComponent={header}
        contentContainerStyle={s.body}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={theme.muted} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        renderItem={({ item, index }) => {
          const meta = TX_META[item.type] || TX_META.adjustment;
          const credit = item.amount > 0;
          const first = index === 0;
          const last = index === txs.length - 1;
          return (
            <View
              style={[
                s.tx,
                { backgroundColor: theme.surface, borderColor: theme.border },
                first && s.txFirst,
                last && s.txLast,
                !first && { borderTopWidth: 0 },
              ]}
            >
              <View style={[s.txIcon, { backgroundColor: credit ? theme.successSoft : theme.surfaceAlt }]}>
                {credit ? <meta.Icon size={17} color={theme.success} /> : <meta.Icon size={17} color={theme.textSecondary} />}
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <AppText size={14.5} weight="medium" color={theme.text} numberOfLines={1}>
                  {meta.label}
                </AppText>
                <AppText size={12} color={theme.muted} numberOfLines={2} style={{ marginTop: 2 }}>
                  {item.note ? `${item.note} · ` : ""}
                  {when(item.createdAt)}
                </AppText>
              </View>
              <AppText size={15} weight="semibold" color={credit ? theme.success : theme.text}>
                {credit ? "+" : "−"}
                {ngn(Math.abs(item.amount))}
              </AppText>
            </View>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={theme.muted} style={{ marginTop: 24 }} />
          ) : (
            <Card style={{ alignItems: "center", paddingVertical: 28 }}>
              <ArrowDownLeft size={22} color={theme.muted} />
              <AppText size={14} weight="medium" color={theme.text} style={{ marginTop: 10 }}>
                No coins yet
              </AppText>
              <AppText size={12.5} color={theme.muted} style={{ marginTop: 4, textAlign: "center" }}>
                Complete a delivery to earn your first {ngn(reward)}.
              </AppText>
            </Card>
          )
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.muted} style={{ marginVertical: 16 }} /> : undefined}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 48 },
  hero: { borderRadius: 24, padding: 22, borderWidth: StyleSheet.hairlineWidth },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  tx: { flexDirection: "row", alignItems: "center", padding: 14, borderWidth: StyleSheet.hairlineWidth },
  txFirst: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  txLast: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  txIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
