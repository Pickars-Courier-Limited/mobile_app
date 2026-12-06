/**
 * Admin → Vouchers. Create custom (PICKARS500) or auto-generated codes, single
 * or batch; list by status; share/copy; send to users; deactivate/reactivate.
 */

import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Share,
  StyleSheet,
  View,
} from "react-native";
import {
  Ban,
  RotateCcw,
  Send,
  Share2,
  Shuffle,
  TicketPercent,
} from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { AppText } from "@/components/texts/AppText";
import { BottomPrompt } from "@/components/modals/BottomPrompt";
import {
  Card,
  Chip,
  Field,
  PillButton,
  Segmented,
  Toggle,
  ngn,
} from "@/components/ui/kit";
import {
  adminRewardsApi,
  type VoucherRow,
  type VoucherSpec,
} from "@/services/api/rewards.api";
import { getErrorMessage } from "@/services/api/errors";
import { useToast } from "@/contexts/ToastContext";

type Status = "active" | "inactive" | "expired" | "all";
const EXPIRY = [
  { key: "none", label: "No expiry", days: 0 },
  { key: "7", label: "7 days", days: 7 },
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
];

const describe = (
  v: Pick<VoucherRow, "discountType" | "value" | "maxDiscount">,
) =>
  v.discountType === "percent"
    ? `${v.value}% off${v.maxDiscount ? ` (max ${ngn(v.maxDiscount)})` : ""}`
    : `${ngn(v.value)} off`;

const shareCodes = (codes: string[], text?: string) =>
  Share.share({
    message:
      codes.length === 1
        ? `Use code ${codes[0]} on Pickars${text ? ` for ${text}` : ""} 🎁`
        : codes.join("\n"),
  }).catch(() => undefined);

export function VouchersPanel() {
  const { theme } = useTheme();
  const toast = useToast();

  // ── create form ──
  const [how, setHow] = useState<"custom" | "auto">("custom");
  const [code, setCode] = useState("");
  const [count, setCount] = useState("1");
  const [prefix, setPrefix] = useState("PK");
  const [kind, setKind] = useState<"fixed" | "percent">("fixed");
  const [value, setValue] = useState("");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minFare, setMinFare] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [onePerUser, setOnePerUser] = useState(true);
  const [expiry, setExpiry] = useState("30");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [created, setCreated] = useState<VoucherRow[]>([]);

  // ── list ──
  const [status, setStatus] = useState<Status>("active");
  const [list, setList] = useState<VoucherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sendFor, setSendFor] = useState<VoucherRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setList(await adminRewardsApi.vouchers(status));
    } catch (e) {
      toast.addToast(
        getErrorMessage(e, "Couldn't load vouchers."),
        "error",
        "Vouchers",
      );
    } finally {
      setLoading(false);
    }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const create = async () => {
    setFormErr(null);
    const v = Number(value);
    if (!(v > 0)) return setFormErr("Enter the discount value.");
    if (kind === "percent" && v > 100)
      return setFormErr("A percentage can't be more than 100.");
    if (how === "custom" && !/^[A-Z0-9-]{3,24}$/.test(code)) {
      return setFormErr("Codes are 3–24 letters, numbers or dashes.");
    }
    const n = Math.max(1, Math.min(500, Number(count) || 1));
    const days = EXPIRY.find((e) => e.key === expiry)?.days || 0;
    const spec: VoucherSpec = {
      ...(how === "custom"
        ? { code }
        : { count: n, prefix: prefix.trim() || "PK" }),
      discountType: kind,
      value: v,
      maxDiscount:
        kind === "percent" && Number(maxDiscount) > 0
          ? Number(maxDiscount)
          : null,
      minFare: Number(minFare) > 0 ? Number(minFare) : 0,
      maxUses: Number(maxUses) > 0 ? Number(maxUses) : null,
      perUserLimit: onePerUser ? 1 : 100,
      expiresAt: days
        ? new Date(Date.now() + days * 86400000).toISOString()
        : null,
      note: note.trim() || undefined,
    };
    setCreating(true);
    try {
      const out = await adminRewardsApi.createVouchers(spec);
      setCreated(out);
      setCode("");
      toast.addToast(
        out.length === 1
          ? `${out[0].code} is live.`
          : `${out.length} codes created.`,
        "success",
        "Voucher created",
      );
      if (status === "active" || status === "all") load();
    } catch (e) {
      setFormErr(getErrorMessage(e, "Couldn't create the voucher."));
    } finally {
      setCreating(false);
    }
  };

  const setActive = async (v: VoucherRow, active: boolean) => {
    setBusyId(v._id);
    try {
      const updated = await adminRewardsApi.setVoucherActive(v._id, active);
      setList((p) =>
        status === "all"
          ? p.map((x) =>
              x._id === v._id
                ? { ...x, ...updated, state: active ? "active" : "inactive" }
                : x,
            )
          : p.filter((x) => x._id !== v._id),
      );
      toast.addToast(
        `${v.code} ${active ? "reactivated" : "deactivated"}.`,
        "success",
        "Voucher updated",
      );
    } catch (e) {
      toast.addToast(
        getErrorMessage(e, "Couldn't update the voucher."),
        "error",
        "Voucher",
      );
    } finally {
      setBusyId(null);
    }
  };

  const batchCount = Math.max(1, Math.min(500, Number(count) || 1));

  return (
    <View style={s.root}>
      {/* ───────── create ───────── */}
      <Card style={{ backgroundColor: theme.surface }}>
        <View style={s.cardHead}>
          <View
            style={[
              s.iconBadge,
              { backgroundColor: theme.surfaceAlt ?? theme.background },
            ]}
          >
            <TicketPercent size={17} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText size={16} weight="semibold" color={theme.text}>
              New voucher
            </AppText>
            <AppText size={12} color={theme.muted}>
              Create a single promo code or generate a batch
            </AppText>
          </View>
        </View>

        <Segmented
          style={s.segFlush}
          options={[
            { key: "custom", label: "Custom code" },
            { key: "auto", label: "Auto-generate" },
          ]}
          value={how}
          onChange={setHow}
        />

        {how === "custom" ? (
          <Field
            label="Code"
            value={code}
            onChangeText={(t) =>
              setCode(t.toUpperCase().replace(/[^A-Z0-9-]/g, ""))
            }
            placeholder="PICKARS500"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={24}
            style={{ letterSpacing: 1.5 }}
          />
        ) : (
          <View style={s.twoCol}>
            <View style={s.col}>
              <Field
                label="How many (1–500)"
                value={count}
                onChangeText={(t) => setCount(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
              />
            </View>
            <View style={s.col}>
              <Field
                label="Prefix"
                value={prefix}
                onChangeText={(t) =>
                  setPrefix(
                    t
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, "")
                      .slice(0, 8),
                  )
                }
                autoCapitalize="characters"
              />
            </View>
          </View>
        )}

        <View style={[s.sectionRule, { backgroundColor: theme.border }]} />

        <Segmented
          style={s.segFlush}
          options={[
            { key: "fixed", label: "₦ amount off" },
            { key: "percent", label: "% off" },
          ]}
          value={kind}
          onChange={setKind}
        />

        <View style={s.twoCol}>
          <View style={s.col}>
            <Field
              label={kind === "fixed" ? "Amount off (₦)" : "Percent off"}
              value={value}
              onChangeText={(t) => setValue(t.replace(/[^\d.]/g, ""))}
              keyboardType="decimal-pad"
              placeholder={kind === "fixed" ? "500" : "10"}
            />
          </View>
          {kind === "percent" && (
            <View style={s.col}>
              <Field
                label="Max discount (₦)"
                value={maxDiscount}
                onChangeText={(t) => setMaxDiscount(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
                placeholder="Optional"
              />
            </View>
          )}
        </View>

        <View style={s.twoCol}>
          <View style={s.col}>
            <Field
              label="Max total uses"
              value={maxUses}
              onChangeText={(t) => setMaxUses(t.replace(/\D/g, ""))}
              keyboardType="number-pad"
              placeholder="Unlimited"
            />
          </View>
          <View style={s.col}>
            <Field
              label="Min. fare (₦)"
              value={minFare}
              onChangeText={(t) => setMinFare(t.replace(/\D/g, ""))}
              keyboardType="number-pad"
              placeholder="None"
            />
          </View>
        </View>

        <AppText
          size={12}
          weight="medium"
          color={theme.muted}
          style={s.fieldCaption}
        >
          Expires
        </AppText>
        <View style={s.chips}>
          {EXPIRY.map((e) => (
            <Chip
              key={e.key}
              label={e.label}
              on={expiry === e.key}
              onPress={() => setExpiry(e.key)}
            />
          ))}
        </View>

        <View
          style={[
            s.toggleBox,
            {
              backgroundColor: theme.surfaceAlt ?? theme.background,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={{ flex: 1, marginRight: 12 }}>
            <AppText size={14} weight="medium" color={theme.text}>
              One use per customer
            </AppText>
            <AppText size={12} color={theme.muted}>
              Prevent the same customer from redeeming twice
            </AppText>
          </View>
          <Toggle value={onePerUser} onValueChange={setOnePerUser} />
        </View>

        <Field
          label="Internal note"
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Instagram giveaway"
          maxLength={200}
        />

        {!!formErr && (
          <AppText size={13} color={theme.primary} style={{ marginBottom: 12 }}>
            {formErr}
          </AppText>
        )}

        <PillButton
          title={
            how === "custom"
              ? "Create voucher"
              : `Generate ${batchCount} code${batchCount > 1 ? "s" : ""}`
          }
          icon={
            how === "auto" ? (
              <Shuffle size={16} color={theme.onPrimary} />
            ) : undefined
          }
          onPress={create}
          loading={creating}
        />

        {created.length > 0 && (
          <View
            style={[
              s.created,
              {
                backgroundColor: theme.surfaceAlt ?? theme.background,
                borderColor: theme.border,
              },
            ]}
          >
            <AppText size={12} weight="medium" color={theme.muted}>
              Just created · {describe(created[0])}
            </AppText>
            <AppText
              size={created.length > 1 ? 14 : 22}
              weight="bold"
              color={theme.text}
              selectable
              style={s.createdCodes}
            >
              {created
                .slice(0, 12)
                .map((v) => v.code)
                .join("   ")}
              {created.length > 12 ? `   +${created.length - 12} more` : ""}
            </AppText>
            <PillButton
              title={
                created.length > 1
                  ? "Copy / share all codes"
                  : "Copy / share code"
              }
              variant="ghost"
              icon={<Share2 size={16} color={theme.text} />}
              onPress={() =>
                shareCodes(
                  created.map((v) => v.code),
                  describe(created[0]),
                )
              }
              style={{ marginTop: 12, height: 44 }}
            />
          </View>
        )}
      </Card>

      {/* ───────── list ───────── */}
      <View style={[s.chips, { marginTop: 8 }]}>
        {(["active", "inactive", "expired", "all"] as Status[]).map((k) => (
          <Chip
            key={k}
            label={k[0].toUpperCase() + k.slice(1)}
            on={status === k}
            onPress={() => setStatus(k)}
          />
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={theme.muted} style={{ marginVertical: 20 }} />
      ) : !list.length ? (
        <Card style={{ backgroundColor: theme.surface }}>
          <AppText
            size={13}
            color={theme.muted}
            style={{ textAlign: "center" }}
          >
            No {status === "all" ? "" : status} vouchers.
          </AppText>
        </Card>
      ) : (
        list.map((v) => {
          const state = v.state || (v.active ? "active" : "inactive");
          const usable = state === "active";
          return (
            <Card key={v._id} style={{ backgroundColor: theme.surface }}>
              <View style={s.voucherTop}>
                <AppText
                  size={17}
                  weight="bold"
                  color={theme.text}
                  selectable
                  style={{ flex: 1, letterSpacing: 1.2 }}
                >
                  {v.code}
                </AppText>
                <View
                  style={[
                    s.badge,
                    {
                      backgroundColor: usable
                        ? theme.successSoft
                        : (theme.surfaceAlt ?? theme.background),
                    },
                  ]}
                >
                  <AppText
                    size={11}
                    weight="semibold"
                    color={usable ? theme.success : theme.muted}
                  >
                    {state.replace("_", " ")}
                  </AppText>
                </View>
              </View>

              <AppText
                size={14}
                weight="medium"
                color={theme.textSecondary}
                style={{ marginTop: 6 }}
              >
                {describe(v)}
                {v.minFare ? ` · min ${ngn(v.minFare)}` : ""}
              </AppText>

              <AppText size={12} color={theme.muted} style={{ marginTop: 4 }}>
                Used {v.usedCount}
                {v.maxUses ? ` / ${v.maxUses}` : ""} ·{" "}
                {(v.perUserLimit || 1) > 1 ? "repeat use" : "once per customer"}{" "}
                ·{" "}
                {v.expiresAt
                  ? `expires ${new Date(v.expiresAt).toLocaleDateString(
                      "en-GB",
                      {
                        day: "numeric",
                        month: "short",
                      },
                    )}`
                  : "no expiry"}
                {v.note ? ` · ${v.note}` : ""}
              </AppText>

              <View style={[s.actions, { borderTopColor: theme.border }]}>
                <Action
                  icon={<Share2 size={14} color={theme.text} />}
                  label="Share"
                  onPress={() => shareCodes([v.code], describe(v))}
                />
                {usable && (
                  <Action
                    icon={<Send size={14} color={theme.text} />}
                    label="Send to users"
                    onPress={() => setSendFor(v)}
                  />
                )}
                {v.active ? (
                  <Action
                    icon={<Ban size={14} color={theme.primary} />}
                    label="Deactivate"
                    danger
                    busy={busyId === v._id}
                    onPress={() => setActive(v, false)}
                  />
                ) : (
                  <Action
                    icon={<RotateCcw size={14} color={theme.text} />}
                    label="Reactivate"
                    busy={busyId === v._id}
                    onPress={() => setActive(v, true)}
                  />
                )}
              </View>
            </Card>
          );
        })
      )}

      <BottomPrompt
        visible={!!sendFor}
        onRequestClose={() => setSendFor(null)}
        eyebrow="SEND VOUCHER"
        title={`Send ${sendFor?.code || ""} to everyone?`}
        message="Every customer gets a push notification and an email with this code. To send it to specific people, select them in Bonuses and tap Send voucher."
        confirmLabel="Send to all users"
        cancelLabel="Cancel"
        onConfirm={async () => {
          const v = sendFor;
          setSendFor(null);
          if (!v) return;
          try {
            const r = await adminRewardsApi.sendVoucher(v._id, { all: true });
            toast.addToast(
              `${r.code} sent to ${r.users} users.`,
              "success",
              "Voucher sent",
            );
          } catch (e) {
            toast.addToast(
              getErrorMessage(e, "Couldn't send the voucher."),
              "error",
              "Voucher",
            );
          }
        }}
      />
    </View>
  );
}

function Action({
  icon,
  label,
  onPress,
  danger,
  busy,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  danger?: boolean;
  busy?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [
        s.action,
        {
          backgroundColor: theme.surfaceAlt ?? theme.background,
          borderColor: theme.border,
          opacity: pressed || busy ? 0.65 : 1,
        },
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={theme.muted} /> : icon}
      <AppText
        size={12.5}
        weight="medium"
        color={danger ? theme.primary : theme.text}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { gap: 12 },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  segFlush: { marginHorizontal: 0, marginVertical: 10 },
  twoCol: { flexDirection: "row", gap: 10 },
  col: { flex: 1 },
  sectionRule: { height: StyleSheet.hairlineWidth, marginVertical: 12 },
  fieldCaption: { marginBottom: 8, marginLeft: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  toggleBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  created: {
    marginTop: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  createdCodes: { marginTop: 6, letterSpacing: 1.5 },
  voucherTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
