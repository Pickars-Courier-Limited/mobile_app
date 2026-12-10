import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
/**
 * Admin → Bonuses & Rewards.
 * Users list (search, sort by rides / app opens / newest / balance), single
 * top-ups, and bulk top-ups (fixed or random range) to selected or all
 * matching users. Every call is re-checked by the server.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { CheckSquare, Coins, Square, TicketPercent, X } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { KeyboardSafe } from "@/components/layout/KeyboardSafe";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import { Card, Chip, Field, PillButton, Segmented, Toggle, ngn } from "@/components/ui/kit";
import { adminRewardsApi, type AdminUserRow, type VoucherRow } from "@/services/api/rewards.api";
import { getErrorMessage } from "@/services/api/errors";
import { useToast } from "@/contexts/ToastContext";

type Sort = "rides" | "opens" | "recent" | "balance";
const SORTS: { key: Sort; label: string }[] = [
  { key: "rides", label: "Most rides" },
  { key: "opens", label: "Most app opens" },
  { key: "recent", label: "Newest" },
  { key: "balance", label: "Highest balance" },
];
const PAGE = 40;

const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "U";

const ago = (iso: string | null) => {
  if (!iso) return "never";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
};

export function BonusesPanel() {
  const { theme } = useTheme();
  const toast = useToast();

  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState<Sort>("rides");
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, AdminUserRow>>({});
  const [single, setSingle] = useState<AdminUserRow | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [voucherOpen, setVoucherOpen] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const r = await adminRewardsApi.users({ q: debounced || undefined, sort, limit: PAGE, skip: 0 });
      if (id !== reqId.current) return;
      setUsers(r.users);
      setTotal(r.total);
    } catch (e) {
      if (id === reqId.current) setError(getErrorMessage(e, "Couldn't load users."));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [debounced, sort]);

  useEffect(() => {
    load();
  }, [load]);

  const more = async () => {
    if (loadingMore || users.length >= total) return;
    setLoadingMore(true);
    try {
      const r = await adminRewardsApi.users({ q: debounced || undefined, sort, limit: PAGE, skip: users.length });
      setUsers((p) => [...p, ...r.users.filter((u) => !p.some((x) => x._id === u._id))]);
    } catch {
      /* ignore */
    } finally {
      setLoadingMore(false);
    }
  };

  const toggle = (u: AdminUserRow) =>
    setSelected((s) => {
      const n = { ...s };
      if (n[u._id]) delete n[u._id];
      else n[u._id] = u;
      return n;
    });
  const selCount = Object.keys(selected).length;

  const applyBalance = (id: string, balance: number) => setUsers((p) => p.map((u) => (u._id === id ? { ...u, walletBalance: balance } : u)));

  return (
    <View>
      <AppText size={13} color={theme.muted} style={{ marginBottom: 12 }}>
        Reward your customers with Pickars Coins. They get a push notification and an email.
      </AppText>

      <Field
        value={q}
        onChangeText={setQ}
        placeholder="Search name, email or phone"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <View style={s.chips}>
        {SORTS.map((o) => (
          <Chip key={o.key} label={o.label} on={sort === o.key} onPress={() => setSort(o.key)} />
        ))}
      </View>

      <View style={s.bulkBar}>
        <AppText size={13} color={theme.muted} style={{ flex: 1 }}>
          {loading ? "Loading…" : `${total.toLocaleString()} user${total === 1 ? "" : "s"}${selCount ? ` · ${selCount} selected` : ""}`}
        </AppText>
        {selCount > 0 && (
          <Pressable onPress={() => setSelected({})} hitSlop={8} style={{ marginRight: 12 }}>
            <AppText size={13} color={theme.primary}>
              Clear
            </AppText>
          </Pressable>
        )}
        {selCount > 0 && (
          <PillButton
            title="Send voucher"
            variant="ghost"
            icon={<TicketPercent size={16} color={theme.text} />}
            onPress={() => setVoucherOpen(true)}
            style={{ height: 40, paddingHorizontal: 12, marginRight: 8 }}
          />
        )}
        <PillButton title="Bulk top-up" variant="inverse" icon={<Coins size={16} color={theme.onInverse} />} onPress={() => setBulkOpen(true)} style={{ height: 40, paddingHorizontal: 14 }} />
      </View>

      {!!error && (
        <Card style={{ marginBottom: 12 }}>
          <AppText size={13} color={theme.primary}>
            {error}
          </AppText>
        </Card>
      )}

      <View style={[s.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {loading && !users.length ? (
          <ActivityIndicator color={theme.muted} style={{ margin: 24 }} />
        ) : !users.length ? (
          <AppText size={13} color={theme.muted} style={{ padding: 20, textAlign: "center" }}>
            No users match.
          </AppText>
        ) : (
          users.map((u, i) => {
            const on = !!selected[u._id];
            return (
              <Pressable
                key={u._id}
                onPress={() => setSingle(u)}
                onLongPress={() => toggle(u)}
                style={({ pressed }) => [
                  s.user,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  (pressed || on) && { backgroundColor: theme.surfaceAlt },
                ]}
              >
                <Pressable onPress={() => toggle(u)} hitSlop={10} style={{ marginRight: 10 }} accessibilityLabel={on ? "Deselect" : "Select"}>
                  {on ? <CheckSquare size={20} color={theme.primary} /> : <Square size={20} color={theme.muted} />}
                </Pressable>
                {u.imageUrl ? (
                  <Image source={{ uri: u.imageUrl }} style={s.avatar} contentFit="cover" />
                ) : (
                  <View style={[s.avatar, { backgroundColor: theme.surfaceAlt, alignItems: "center", justifyContent: "center" }]}>
                    <AppText size={13} weight="semibold" color={theme.textSecondary}>
                      {initials(u.name)}
                    </AppText>
                  </View>
                )}
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <AppText size={14.5} weight="medium" color={theme.text} numberOfLines={1}>
                    {u.name || "Unnamed"}
                  </AppText>
                  <AppText size={12} color={theme.muted} numberOfLines={1}>
                    {u.email || u.phoneNumber || "—"}
                  </AppText>
                  <AppText size={11.5} color={theme.muted} style={{ marginTop: 3 }}>
                    {u.rides} rides · {u.appOpenCount} opens · last {ago(u.lastOpenedAt)}
                  </AppText>
                </View>
                <AppText size={14} weight="semibold" color={theme.success}>
                  {ngn(u.walletBalance)}
                </AppText>
              </Pressable>
            );
          })
        )}
      </View>
      {users.length < total && (
        <PillButton title={loadingMore ? "Loading…" : `Load more (${total - users.length} left)`} variant="ghost" onPress={more} loading={loadingMore} style={{ marginTop: 12 }} />
      )}
      <AppText size={11.5} color={theme.muted} style={{ marginTop: 10, textAlign: "center" }}>
        Tap a user to top up · tap the box (or long-press) to select for bulk
      </AppText>

      <SingleTopUp
        user={single}
        onClose={() => setSingle(null)}
        onDone={(id, bal, amt) => {
          applyBalance(id, bal);
          toast.addToast(`${ngn(amt)} added. New balance ${ngn(bal)}.`, "success", "Coins sent");
        }}
      />
      <SendVoucher
        visible={voucherOpen}
        onClose={() => setVoucherOpen(false)}
        userIds={Object.keys(selected)}
        onDone={(msg) => toast.addToast(msg, "success", "Voucher sent")}
      />
      <BulkTopUp
        visible={bulkOpen}
        onClose={() => setBulkOpen(false)}
        selected={Object.values(selected)}
        matchingTotal={total}
        q={debounced}
        onDone={(msg) => {
          toast.addToast(msg, "success", "Bulk top-up done");
          setSelected({});
          load();
        }}
      />
    </View>
  );
}

// ───────── sheets ─────────
function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafe>
        <BlurBackdrop onPress={onClose} />
        <View style={{ flex: 1 }} pointerEvents="box-none" />
        <View style={[s.sheet, { backgroundColor: theme.elevated, borderColor: theme.border }]}>
          <View style={s.sheetHead}>
            <AppText size={17} weight="semibold" color={theme.text} style={{ flex: 1 }}>
              {title}
            </AppText>
            <Pressable onPress={onClose} hitSlop={10} style={[s.close, { backgroundColor: theme.surfaceAlt }]}>
              <X size={16} color={theme.text} />
            </Pressable>
          </View>
          {/* Body scrolls; the sheet never grows past 85% of the screen. */}
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardSafe>
    </Modal>
  );
}

const QUICK = [100, 200, 500, 1000];

function SendVoucher({ visible, onClose, userIds, onDone }: { visible: boolean; onClose: () => void; userIds: string[]; onDone: (m: string) => void }) {
  const { theme } = useTheme();
  const [list, setList] = useState<VoucherRow[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setPick(null);
    setErr(null);
    setList(null);
    adminRewardsApi
      .vouchers("active")
      .then(setList)
      .catch((e) => setErr(getErrorMessage(e, "Couldn't load vouchers.")));
  }, [visible]);

  const send = async () => {
    if (!pick) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await adminRewardsApi.sendVoucher(pick, { userIds, note: note.trim() || undefined });
      onDone(`${r.code} sent to ${r.users} user${r.users === 1 ? "" : "s"}.`);
      onClose();
    } catch (e) {
      setErr(getErrorMessage(e, "Couldn't send the voucher."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`Send a voucher to ${userIds.length} user${userIds.length === 1 ? "" : "s"}`}>
      {!list ? (
        <ActivityIndicator color={theme.muted} style={{ margin: 20 }} />
      ) : !list.length ? (
        <AppText size={13} color={theme.muted} style={{ marginBottom: 16 }}>
          No active vouchers. Create one in the Vouchers tab first.
        </AppText>
      ) : (
        <View style={s.chips}>
          {list.slice(0, 30).map((v) => (
            <Chip key={v._id} label={`${v.code} · ${v.discountType === "percent" ? `${v.value}%` : ngn(v.value)}`} on={pick === v._id} onPress={() => setPick(v._id)} />
          ))}
        </View>
      )}
      <Field label="Message (optional)" value={note} onChangeText={setNote} placeholder="A little thank-you from us" maxLength={200} />
      {!!err && (
        <AppText size={13} color={theme.primary} style={{ marginBottom: 10 }}>
          {err}
        </AppText>
      )}
      <PillButton title="Send push + email" onPress={send} loading={busy} disabled={!pick} />
    </Sheet>
  );
}

function SingleTopUp({ user, onClose, onDone }: { user: AdminUserRow | null; onClose: () => void; onDone: (id: string, balance: number, amount: number) => void }) {
  const { theme } = useTheme();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setAmount("");
      setNote("");
      setNotify(true);
      setErr(null);
    }
  }, [user]);

  const submit = async () => {
    if (!user) return;
    const a = Number(amount);
    if (!(a > 0)) return setErr("Enter an amount.");
    setBusy(true);
    setErr(null);
    try {
      const r = await adminRewardsApi.topUp(user._id, a, note.trim() || "Bonus from Pickars", notify);
      onDone(user._id, r.balance, a);
      onClose();
    } catch (e) {
      setErr(getErrorMessage(e, "Couldn't top up."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={!!user} onClose={onClose} title={`Top up ${user?.name || ""}`}>
      <AppText size={13} color={theme.muted} style={{ marginBottom: 14 }}>
        Current balance {ngn(user?.walletBalance)} · {user?.rides ?? 0} rides
      </AppText>
      <View style={s.chips}>
        {QUICK.map((v) => (
          <Chip key={v} label={ngn(v)} on={amount === String(v)} onPress={() => setAmount(String(v))} />
        ))}
      </View>
      <Field label="Amount (₦)" value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="500" prefix="₦" error={err} />
      <Field label="Reason / note (shown to the user)" value={note} onChangeText={setNote} placeholder="Thanks for being a loyal customer" maxLength={200} />
      <View style={s.notifyRow}>
        <AppText size={14} color={theme.text} style={{ flex: 1 }}>
          Send push + email
        </AppText>
        <Toggle value={notify} onValueChange={setNotify} />
      </View>
      <PillButton title={amount ? `Send ${ngn(Number(amount))}` : "Send coins"} onPress={submit} loading={busy} disabled={!amount} />
    </Sheet>
  );
}

function BulkTopUp({
  visible,
  onClose,
  selected,
  matchingTotal,
  q,
  onDone,
}: {
  visible: boolean;
  onClose: () => void;
  selected: AdminUserRow[];
  matchingTotal: number;
  q: string;
  onDone: (msg: string) => void;
}) {
  const { theme } = useTheme();
  const [target, setTarget] = useState<"selected" | "all">("all");
  const [mode, setMode] = useState<"fixed" | "random">("fixed");
  const [amount, setAmount] = useState("");
  const [min, setMin] = useState("100");
  const [max, setMax] = useState("500");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (visible) {
      setTarget(selected.length ? "selected" : "all");
      setErr(null);
    }
  }, [visible, selected.length]);

  const count = target === "selected" ? selected.length : matchingTotal;
  const estimate = useMemo(() => {
    if (mode === "fixed") return count * (Number(amount) || 0);
    return count * (((Number(min) || 0) + (Number(max) || 0)) / 2);
  }, [mode, count, amount, min, max]);

  const validate = () => {
    if (!count) return "No users to credit.";
    if (mode === "fixed" && !(Number(amount) > 0)) return "Enter an amount.";
    if (mode === "random" && !(Number(min) > 0 && Number(max) >= Number(min))) return "Set a valid min–max range.";
    return null;
  };

  const run = async () => {
    setConfirm(false);
    setBusy(true);
    setErr(null);
    try {
      const r = await adminRewardsApi.bulkTopUp({
        mode,
        amount: mode === "fixed" ? Number(amount) : undefined,
        min: mode === "random" ? Number(min) : undefined,
        max: mode === "random" ? Number(max) : undefined,
        userIds: target === "selected" ? selected.map((u) => u._id) : undefined,
        all: target === "all" ? true : undefined,
        q: target === "all" ? q || undefined : undefined,
        note: note.trim() || "Bonus from Pickars",
        notify,
      });
      onDone(`${r.users} user${r.users === 1 ? "" : "s"} got ${ngn(r.totalAmount)} in total.${r.failed?.length ? ` ${r.failed.length} failed.` : ""}`);
      onClose();
    } catch (e) {
      setErr(getErrorMessage(e, "Bulk top-up failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Bulk top-up">
      <Segmented
        options={[
          { key: "selected", label: `Selected (${selected.length})` },
          { key: "all", label: q ? `All matching (${matchingTotal})` : `All users (${matchingTotal})` },
        ]}
        value={target}
        onChange={setTarget}
      />
      <Segmented
        options={[
          { key: "fixed", label: "Fixed amount" },
          { key: "random", label: "Random range" },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === "fixed" ? (
        <Field label="Amount per user (₦)" value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" placeholder="200" prefix="₦" />
      ) : (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Min (₦)" value={min} onChangeText={(t) => setMin(t.replace(/\D/g, ""))} keyboardType="number-pad" prefix="₦" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Max (₦)" value={max} onChangeText={(t) => setMax(t.replace(/\D/g, ""))} keyboardType="number-pad" prefix="₦" />
          </View>
        </View>
      )}
      <Field label="Reason / note" value={note} onChangeText={setNote} placeholder="Holiday bonus 🎄" maxLength={200} />
      <View style={s.notifyRow}>
        <AppText size={14} color={theme.text} style={{ flex: 1 }}>
          Send push + email
        </AppText>
        <Toggle value={notify} onValueChange={setNotify} />
      </View>
      {!!err && (
        <AppText size={13} color={theme.primary} style={{ marginBottom: 10 }}>
          {err}
        </AppText>
      )}
      <AppText size={12} color={theme.muted} style={{ marginBottom: 10 }}>
        {count.toLocaleString()} user{count === 1 ? "" : "s"} · about {ngn(Math.round(estimate))} in total
      </AppText>
      <PillButton
        title="Review & send"
        onPress={() => {
          const v = validate();
          if (v) return setErr(v);
          setConfirm(true);
        }}
        loading={busy}
      />
      <BottomPrompt
        visible={confirm}
        onRequestClose={() => setConfirm(false)}
        eyebrow="BULK TOP-UP"
        title={`Credit ${count.toLocaleString()} user${count === 1 ? "" : "s"}?`}
        message={
          mode === "fixed"
            ? `Each gets ${ngn(Number(amount))} (${ngn(estimate)} total). This can't be undone.`
            : `Each gets a random ${ngn(Number(min))}–${ngn(Number(max))} (about ${ngn(Math.round(estimate))} total). This can't be undone.`
        }
        confirmLabel="Send coins"
        cancelLabel="Back"
        onConfirm={run}
      />
    </Sheet>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  bulkBar: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  list: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  user: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingBottom: 36, borderWidth: StyleSheet.hairlineWidth, maxHeight: "85%" },
  sheetHead: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  notifyRow: { flexDirection: "row", alignItems: "center", marginBottom: 16, marginTop: 2 },
});
