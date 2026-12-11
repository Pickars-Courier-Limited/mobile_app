/**
 * Admin → Riders / Customers.
 *  Riders: search, edit details (name, phone, plate, NIN, vehicle…), add,
 *          suspend / unsuspend, delete, and review profile-edit requests
 *          (grant a 30-min window, then approve, re-edit or reject).
 *  Customers: search, suspend / unsuspend.
 * Suspended accounts can't sign in; open sessions end straight away.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/contexts/ThemeContext";
import { useToast } from "@/contexts/ToastContext";
import { showAlert } from "@/components/modals/AppAlert";
import { BlurBackdrop } from "@/components/modals/BlurBackdrop";
import { adminPeopleApi, type AdminCustomer, type AdminRider, type EditFields, type RiderEditReq } from "@/services/api/adminPeople.api";

const RED = "#DC2626";
const GREEN = "#16A34A";
const AMBER = "#D97706";
const BLUE = "#2563EB";

const name = (p: { firstName?: string; lastName?: string }) => [p.firstName, p.lastName].filter(Boolean).join(" ") || "No name";
const initials = (s: string) => s.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function useColors() {
  const { theme, isDark } = useTheme();
  return {
    theme,
    card: isDark ? "#121212" : "#F4F4F4",
    field: isDark ? "rgba(255,255,255,0.07)" : "#FFFFFF",
    ink: isDark ? "#FFFFFF" : "#0F0F10",
    onInk: isDark ? "#0F0F10" : "#FFFFFF",
    sheet: isDark ? "#161616" : "#FFFFFF",
  };
}

function Avatar({ uri, label, size = 44 }: { uri: string | null; label: string; size?: number }) {
  const c = useColors();
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.field, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: c.theme.textSecondary, fontFamily: "Lufga-SemiBold", fontSize: size * 0.36 }}>{initials(label)}</Text>
    </View>
  );
}

function Pill({ text, color }: { text: string; color: string }) {
  return (
    <View style={[s.pill, { backgroundColor: color + "22" }]}>
      <Text style={[s.pillText, { color }]}>{text}</Text>
    </View>
  );
}

function Btn({ label, onPress, tone = "ink", busy, disabled, flex }: { label: string; onPress: () => void; tone?: "ink" | "ghost" | "red" | "green"; busy?: boolean; disabled?: boolean; flex?: boolean }) {
  const c = useColors();
  const bg = tone === "ink" ? c.ink : tone === "red" ? RED : tone === "green" ? GREEN : "transparent";
  const fg = tone === "ink" ? c.onInk : tone === "ghost" ? c.theme.text : "#FFFFFF";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        flex && { flex: 1 },
        { backgroundColor: bg, borderWidth: tone === "ghost" ? 1 : 0, borderColor: c.theme.border, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

function Field({ label, value, onChange, keyboard, caps = "words" }: { label: string; value: string; onChange: (v: string) => void; keyboard?: "phone-pad" | "number-pad" | "email-address"; caps?: "words" | "characters" | "none" }) {
  const c = useColors();
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={[s.label, { color: c.theme.textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboard}
        autoCapitalize={caps}
        placeholderTextColor={c.theme.muted}
        style={[s.input, { backgroundColor: c.field, color: c.theme.text, borderWidth: 1, borderColor: c.theme.inputBorder }]}
      />
    </View>
  );
}

function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <BlurBackdrop onPress={onClose} />
        <View style={[s.sheet, { backgroundColor: c.sheet, paddingBottom: insets.bottom + 16, maxHeight: "90%" }]}>
          <View style={[s.grab, { backgroundColor: c.theme.border }]} />
          <View style={s.sheetHead}>
            <Text style={[s.sheetTitle, { color: c.theme.text }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={c.theme.textSecondary} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Ask for a short reason / note, then run. */
const askReason = (title: string, message: string, cta: string, run: (note: string) => void) =>
  showAlert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: cta, style: "destructive", onPress: () => run("") },
  ]);

// ============================================================== Riders

const EMPTY: Partial<AdminRider> = { firstName: "", lastName: "", phoneNumber: "", email: "", plateNumber: "", NIN: "", vehicleType: "", vehicleName: "", vehicleColor: "" };

function RiderEditor({ rider, onClose, onSaved }: { rider: AdminRider | "new" | null; onClose: () => void; onSaved: () => void }) {
  const c = useColors();
  const toast = useToast();
  const isNew = rider === "new";
  const [f, setF] = useState<Partial<AdminRider>>(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (rider && rider !== "new") setF({ ...rider });
    else if (rider === "new") setF(EMPTY);
  }, [rider]);

  const set = (k: keyof AdminRider) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy("save");
    try {
      const body = { firstName: f.firstName, lastName: f.lastName, phoneNumber: f.phoneNumber, email: f.email, plateNumber: f.plateNumber, NIN: f.NIN, vehicleType: f.vehicleType, vehicleName: f.vehicleName, vehicleColor: f.vehicleColor };
      if (isNew) await adminPeopleApi.addRider(body);
      else await adminPeopleApi.updateRider((rider as AdminRider).id, body);
      toast.addToast(isNew ? "The rider can now sign in with their phone number." : "Rider details saved.", "success", isNew ? "Rider added" : "Saved");
      onSaved();
      onClose();
    } catch (e: any) {
      toast.addToast(e.message, "error", "Couldn't save");
    } finally {
      setBusy(null);
    }
  };

  const r = rider && rider !== "new" ? rider : null;
  const suspend = () => {
    if (!r) return;
    const on = !r.suspended;
    showAlert(
      on ? `Suspend ${name(r)}?` : `Unsuspend ${name(r)}?`,
      on ? "They'll be signed out now and can't sign in or take rides until you unsuspend them." : "They'll be able to sign in and take rides again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: on ? "Suspend" : "Unsuspend",
          style: on ? "destructive" : "default",
          onPress: async () => {
            setBusy("suspend");
            try {
              await adminPeopleApi.suspendRider(r.id, on);
              toast.addToast(on ? `${name(r)} is suspended and signed out.` : `${name(r)} can sign in again.`, "success", on ? "Rider suspended" : "Rider unsuspended");
              onSaved();
              onClose();
            } catch (e: any) {
              toast.addToast(e.message, "error");
            } finally {
              setBusy(null);
            }
          },
        },
      ]
    );
  };
  const remove = () => {
    if (!r) return;
    showAlert(`Delete ${name(r)}?`, "This permanently deletes the rider's account. Their past rides stay. This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete rider",
        style: "destructive",
        onPress: async () => {
          setBusy("delete");
          try {
            await adminPeopleApi.deleteRider(r.id);
            toast.addToast(`${name(r)} was deleted.`, "success", "Rider deleted");
            onSaved();
            onClose();
          } catch (e: any) {
            toast.addToast(e.message, "error", "Couldn't delete");
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  return (
    <Sheet visible={!!rider} onClose={onClose} title={isNew ? "Add a rider" : "Rider details"}>
      {r ? (
        <View style={s.riderHead}>
          <Avatar uri={r.imageUrl} label={name(r)} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={[s.rowTitle, { color: c.theme.text, fontSize: 17 }]}>{name(r)}</Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              {r.suspended ? <Pill text="Suspended" color={RED} /> : r.online ? <Pill text="Online" color={GREEN} /> : <Pill text="Offline" color="#71717A" />}
              {!r.verified ? <Pill text="Not verified" color={AMBER} /> : null}
              <Pill text={`★ ${r.rating ? r.rating.toFixed(1) : "–"} (${r.ratings})`} color={AMBER} />
            </View>
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="First name" value={f.firstName || ""} onChange={set("firstName")} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Last name" value={f.lastName || ""} onChange={set("lastName")} />
        </View>
      </View>
      <Field label="Phone number" value={f.phoneNumber || ""} onChange={set("phoneNumber")} keyboard="phone-pad" caps="none" />
      <Field label="Email (optional)" value={f.email || ""} onChange={set("email")} keyboard="email-address" caps="none" />
      <Field label="Plate number" value={f.plateNumber || ""} onChange={set("plateNumber")} caps="characters" />
      <Field label="NIN (11 digits)" value={f.NIN || ""} onChange={set("NIN")} keyboard="number-pad" caps="none" />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Vehicle type" value={f.vehicleType || ""} onChange={set("vehicleType")} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Colour" value={f.vehicleColor || ""} onChange={set("vehicleColor")} />
        </View>
      </View>
      <Field label="Vehicle name" value={f.vehicleName || ""} onChange={set("vehicleName")} />
      <View style={{ marginTop: 18, gap: 10 }}>
        <Btn label={isNew ? "Add rider" : "Save changes"} onPress={save} busy={busy === "save"} />
        {r && !r.verified ? (
          <Btn
            tone="green"
            label="Verify rider (lets them take rides)"
            busy={busy === "verify"}
            onPress={async () => {
              setBusy("verify");
              try {
                await adminPeopleApi.updateRider(r.id, { verified: true });
                toast.addToast(`${name(r)} can now take rides.`, "success", "Rider verified");
                onSaved();
                onClose();
              } catch (e: any) {
                toast.addToast(e.message, "error");
              } finally {
                setBusy(null);
              }
            }}
          />
        ) : null}
        {r ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Btn flex tone={r.suspended ? "green" : "ghost"} label={r.suspended ? "Unsuspend" : "Suspend"} onPress={suspend} busy={busy === "suspend"} />
            <Btn flex tone="red" label="Delete" onPress={remove} busy={busy === "delete"} />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

function EditReview({ req, onClose, onDone }: { req: RiderEditReq | null; onClose: () => void; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [f, setF] = useState<EditFields>({});
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => setF({ ...(req?.proposed || {}) }), [req]);
  if (!req) return null;

  const act = async (kind: "grant" | "deny" | "approve" | "reject") => {
    setBusy(kind);
    try {
      if (kind === "grant") await adminPeopleApi.grant(req.id);
      if (kind === "deny") await adminPeopleApi.deny(req.id);
      if (kind === "reject") await adminPeopleApi.reject(req.id);
      if (kind === "approve") await adminPeopleApi.approve(req.id, f);
      const words = {
        grant: ["Window open", `${req.rider.name} has 30 minutes to make the change.`],
        deny: ["Request declined", `${req.rider.name} was told.`],
        approve: ["Changes saved", `${req.rider.name}'s profile is updated.`],
        reject: ["Changes rejected", `${req.rider.name} was told.`],
      }[kind];
      toast.addToast(words[1], "success", words[0]);
      onDone();
      onClose();
    } catch (e: any) {
      toast.addToast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const Compare = ({ k, label }: { k: keyof EditFields; label: string }) => {
    if (!(k in (req.proposed || {}))) return null;
    const before = req.before?.[k] || "—";
    return k === "imageUrl" ? (
      <View style={{ marginTop: 14 }}>
        <Text style={[s.label, { color: c.theme.textSecondary }]}>{label}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Avatar uri={req.before?.imageUrl || null} label={req.rider.name} size={64} />
          <Ionicons name="arrow-forward" size={18} color={c.theme.muted} />
          <Avatar uri={f.imageUrl || null} label={req.rider.name} size={64} />
          {f.imageUrl ? (
            <Pressable onPress={() => setF((x) => { const { imageUrl, ...rest } = x; return rest; })} hitSlop={8}>
              <Text style={{ color: RED, fontFamily: "Lufga-Medium", fontSize: 13 }}>Don't use</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    ) : (
      <View>
        <Field label={`${label} · was "${before}"`} value={f[k] || ""} onChange={(v) => setF((x) => ({ ...x, [k]: v }))} keyboard={k === "phoneNumber" ? "phone-pad" : undefined} caps={k === "phoneNumber" ? "none" : "words"} />
      </View>
    );
  };

  return (
    <Sheet visible onClose={onClose} title="Profile change request">
      <View style={s.riderHead}>
        <Avatar uri={req.rider.imageUrl} label={req.rider.name} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={[s.rowTitle, { color: c.theme.text }]}>{req.rider.name}</Text>
          <Text style={[s.rowSub, { color: c.theme.textSecondary }]}>{req.rider.phoneNumber}</Text>
        </View>
      </View>
      {req.reason ? (
        <View style={[s.quote, { backgroundColor: c.field }]}>
          <Text style={[s.rowSub, { color: c.theme.text }]}>"{req.reason}"</Text>
        </View>
      ) : null}

      {req.status === "requested" ? (
        <View style={{ marginTop: 16, gap: 10 }}>
          <Text style={[s.rowSub, { color: c.theme.textSecondary }]}>Grant gives them 30 minutes to change their name, photo or phone. You'll check the changes before they're saved.</Text>
          <Btn label="Grant 30 minutes" tone="green" onPress={() => act("grant")} busy={busy === "grant"} />
          <Btn label="Decline" tone="ghost" onPress={() => act("deny")} busy={busy === "deny"} />
        </View>
      ) : req.status === "granted" ? (
        <Text style={[s.rowSub, { color: c.theme.textSecondary, marginTop: 16 }]}>
          Waiting for the rider to send changes. Window closes at {req.windowEndsAt ? new Date(req.windowEndsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—"}.
        </Text>
      ) : req.status === "submitted" ? (
        <>
          <Text style={[s.rowSub, { color: c.theme.textSecondary, marginTop: 14 }]}>Check the changes. You can correct them before approving.</Text>
          <Compare k="imageUrl" label="Photo" />
          <Compare k="firstName" label="First name" />
          <Compare k="lastName" label="Last name" />
          <Compare k="phoneNumber" label="Phone number" />
          <View style={{ marginTop: 18, gap: 10 }}>
            <Btn label="Approve & save" tone="green" onPress={() => act("approve")} busy={busy === "approve"} disabled={!Object.keys(f).length} />
            <Btn label="Reject" tone="ghost" onPress={() => act("reject")} busy={busy === "reject"} />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

const STATUS: Record<string, [string, string]> = {
  requested: ["Asking", AMBER],
  granted: ["Editing now", BLUE],
  submitted: ["To review", GREEN],
};

export function RidersPanel() {
  const c = useColors();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"" | "online" | "suspended">("");
  const [rows, setRows] = useState<AdminRider[] | null>(null);
  const [total, setTotal] = useState(0);
  const [edits, setEdits] = useState<RiderEditReq[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<AdminRider | "new" | null>(null);
  const [review, setReview] = useState<RiderEditReq | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, e] = await Promise.all([adminPeopleApi.riders(q, filter), adminPeopleApi.edits("open").catch(() => [])]);
      setRows(r.list);
      setTotal(r.total);
      setEdits(e);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [q, filter]);

  useEffect(() => {
    const t = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  return (
    <View>
      {edits.length ? (
        <View style={{ marginBottom: 18 }}>
          <Text style={[s.section, { color: c.theme.muted }]}>PROFILE CHANGE REQUESTS · {edits.length}</Text>
          <View style={[s.card, { backgroundColor: c.card }]}>
            {edits.map((e, i) => (
              <Pressable key={e.id} onPress={() => setReview(e)} style={[s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.theme.border }]}>
                <Avatar uri={e.rider.imageUrl} label={e.rider.name} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.rowTitle, { color: c.theme.text }]} numberOfLines={1}>{e.rider.name}</Text>
                  <Text style={[s.rowSub, { color: c.theme.textSecondary }]} numberOfLines={1}>{e.reason || "No reason given"}</Text>
                </View>
                <Pill text={STATUS[e.status]?.[0] || e.status} color={STATUS[e.status]?.[1] || "#71717A"} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View style={[s.search, { backgroundColor: c.card, borderWidth: 1, borderColor: c.theme.inputBorder }]}>
        <Ionicons name="search" size={17} color={c.theme.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Name, phone, plate or NIN" placeholderTextColor={c.theme.muted} style={[s.searchInput, { color: c.theme.text }]} autoCapitalize="none" />
      </View>
      <View style={s.filters}>
        {([["", "All"], ["online", "Online"], ["suspended", "Suspended"]] as const).map(([k, l]) => (
          <Pressable key={k} onPress={() => setFilter(k)} style={[s.chip, { backgroundColor: filter === k ? c.ink : c.card }]}>
            <Text style={[s.chipText, { color: filter === k ? c.onInk : c.theme.text }]}>{l}</Text>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => setOpen("new")} style={[s.chip, { backgroundColor: c.ink, flexDirection: "row", gap: 4 }]} accessibilityRole="button">
          <Ionicons name="add" size={16} color={c.onInk} />
          <Text style={[s.chipText, { color: c.onInk }]}>Add</Text>
        </Pressable>
      </View>

      {error ? <Text style={[s.rowSub, { color: RED, textAlign: "center", marginVertical: 12 }]}>{error}</Text> : null}
      {!rows ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={c.theme.textSecondary} />
      ) : (
        <>
          <Text style={[s.section, { color: c.theme.muted }]}>{total} RIDER{total === 1 ? "" : "S"}</Text>
          <View style={[s.card, { backgroundColor: c.card }]}>
            {rows.length === 0 ? <Text style={[s.rowSub, { color: c.theme.textSecondary, padding: 16, textAlign: "center" }]}>No riders found.</Text> : null}
            {rows.map((r, i) => (
              <Pressable key={r.id} onPress={() => setOpen(r)} style={[s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.theme.border }]}>
                <Avatar uri={r.imageUrl} label={name(r)} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.rowTitle, { color: c.theme.text }]} numberOfLines={1}>{name(r)}</Text>
                  <Text style={[s.rowSub, { color: c.theme.textSecondary }]} numberOfLines={1}>
                    {r.phoneNumber} · {r.plateNumber || "No plate"}
                  </Text>
                </View>
                {r.suspended ? <Pill text="Suspended" color={RED} /> : !r.verified ? <Pill text="Not verified" color={AMBER} /> : r.online ? <Pill text="Online" color={GREEN} /> : null}
                <Ionicons name="chevron-forward" size={16} color={c.theme.muted} />
              </Pressable>
            ))}
          </View>
        </>
      )}
      <RiderEditor rider={open} onClose={() => setOpen(null)} onSaved={load} />
      <EditReview req={review} onClose={() => setReview(null)} onDone={load} />
    </View>
  );
}

// ============================================================== Customers

export function CustomersPanel() {
  const c = useColors();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [onlySuspended, setOnlySuspended] = useState(false);
  const [rows, setRows] = useState<AdminCustomer[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminPeopleApi.customers(q, onlySuspended ? "suspended" : "");
      setRows(r.list);
      setTotal(r.total);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [q, onlySuspended]);
  useEffect(() => {
    const t = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const toggle = (u: AdminCustomer) => {
    const on = !u.suspended;
    showAlert(
      on ? `Suspend ${name(u)}?` : `Unsuspend ${name(u)}?`,
      on ? "They'll be signed out now and can't sign in or book until you unsuspend them." : "They'll be able to sign in and book again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: on ? "Suspend" : "Unsuspend",
          style: on ? "destructive" : "default",
          onPress: async () => {
            try {
              await adminPeopleApi.suspendCustomer(u.id, on);
              toast.addToast(on ? `${name(u)} is suspended and signed out.` : `${name(u)} can sign in again.`, "success", on ? "Customer suspended" : "Customer unsuspended");
              load();
            } catch (e: any) {
              toast.addToast(e.message, "error");
            }
          },
        },
      ]
    );
  };

  return (
    <View>
      <View style={[s.search, { backgroundColor: c.card, borderWidth: 1, borderColor: c.theme.inputBorder }]}>
        <Ionicons name="search" size={17} color={c.theme.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Name, phone or email" placeholderTextColor={c.theme.muted} style={[s.searchInput, { color: c.theme.text }]} autoCapitalize="none" />
      </View>
      <View style={s.filters}>
        {([[false, "All"], [true, "Suspended"]] as const).map(([k, l]) => (
          <Pressable key={l} onPress={() => setOnlySuspended(k)} style={[s.chip, { backgroundColor: onlySuspended === k ? c.ink : c.card }]}>
            <Text style={[s.chipText, { color: onlySuspended === k ? c.onInk : c.theme.text }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text style={[s.rowSub, { color: RED, textAlign: "center", marginVertical: 12 }]}>{error}</Text> : null}
      {!rows ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={c.theme.textSecondary} />
      ) : (
        <>
          <Text style={[s.section, { color: c.theme.muted }]}>{total} CUSTOMER{total === 1 ? "" : "S"}</Text>
          <View style={[s.card, { backgroundColor: c.card }]}>
            {rows.length === 0 ? <Text style={[s.rowSub, { color: c.theme.textSecondary, padding: 16, textAlign: "center" }]}>No customers found.</Text> : null}
            {rows.map((u, i) => (
              <View key={u.id} style={[s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.theme.border }]}>
                <Avatar uri={u.imageUrl} label={name(u)} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.rowTitle, { color: c.theme.text }]} numberOfLines={1}>{name(u)}</Text>
                  <Text style={[s.rowSub, { color: c.theme.textSecondary }]} numberOfLines={1}>{u.phoneNumber || u.email}</Text>
                </View>
                <Pressable onPress={() => toggle(u)} style={[s.chip, { backgroundColor: u.suspended ? GREEN + "22" : RED + "18" }]} accessibilityRole="button">
                  <Text style={[s.chipText, { color: u.suspended ? GREEN : RED }]}>{u.suspended ? "Unsuspend" : "Suspend"}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 11, fontFamily: "Lufga-Bold", letterSpacing: 1.2, marginBottom: 10, marginLeft: 4 },
  card: { borderRadius: 20, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowTitle: { fontSize: 15, fontFamily: "Lufga-SemiBold" },
  rowSub: { fontSize: 13, fontFamily: "Lufga-Regular", marginTop: 2, lineHeight: 18 },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontSize: 11, fontFamily: "Lufga-SemiBold" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 14, height: 46 },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Lufga-Regular" },
  filters: { flexDirection: "row", gap: 8, marginVertical: 12, alignItems: "center" },
  chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, alignItems: "center", justifyContent: "center" },
  chipText: { fontSize: 13, fontFamily: "Lufga-Medium" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 8 },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 10 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sheetTitle: { fontSize: 19, fontFamily: "Lufga-SemiBold" },
  riderHead: { flexDirection: "row", alignItems: "center", gap: 14, marginVertical: 8 },
  label: { fontSize: 12, fontFamily: "Lufga-Medium", marginBottom: 6 },
  input: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, fontFamily: "Lufga-Regular" },
  btn: { borderRadius: 999, paddingVertical: 15, alignItems: "center", justifyContent: "center" },
  btnText: { fontSize: 15, fontFamily: "Lufga-SemiBold" },
  quote: { borderRadius: 12, padding: 12, marginTop: 6 },
});
