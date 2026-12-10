/**
 * The abandoned-draft Live Activity.
 *
 * The booking flow is three screens — delivery_locations → choose_an_option →
 * (book) — and people leave halfway all the time. Each screen reports what the
 * customer has filled in so far with `rememberDraft()`; nothing is shown yet.
 * When the app goes to the background with an unfinished draft (and no booking
 * in flight), `onAppBackgrounded()` starts a local Live Activity reminding them,
 * with a staleDate two hours out so it fades by itself instead of nagging.
 *
 * The draft is kept in AsyncStorage as well as memory, so a draft abandoned
 * before the app was killed can still be resumed from the card's deep link.
 *
 * Handover: a draft is addressed by its local `draftId`, a delivery by the
 * ride's `_id` — the server has to be able to push to a ride by its own id, so
 * the two cards cannot share one `orderRef`. On submit, `deliveryActivity.ts`
 * ends the draft card and starts the delivery card in the same tick, which
 * reads as one card changing state.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DeliveryActivityAttributes, DeliveryActivityState } from "./types";
import { STALE_SECONDS } from "./types";
import { DEEP_LINKS } from "./rideState";
import { endActivity, isAllowed, startActivity, updateActivity } from "./native";

const DRAFT_KEY = "pr_liveActivityDraft";

/** What a booking screen knows about the half-finished order. */
export interface DraftSnapshot {
  /** Stable id for this attempt; one draft at a time. */
  draftId: string;
  pickupAddress?: string | null;
  dropoffAddress?: string | null;
  stopCount?: number;
  deliveryMode?: "multi_dropoff" | "multi_pickup";
  /** Set once the fare has been quoted (choose_an_option). */
  priceLabel?: string | null;
  /** Which screen they got to: how far along the form is. */
  step: "addresses" | "options" | "confirming";
  /**
   * Opaque, JSON-serialisable snapshot of the booking screen's own state
   * (addresses WITH their coordinates, receivers, package types, mode). This
   * service never looks inside it — it exists so the card's deep link can put
   * the customer back exactly where they stopped, which addresses alone
   * cannot do: a Google address without its lat/lng can't be priced.
   */
  form?: Record<string, unknown> | null;
  /** Epoch ms of the last edit. */
  touchedAt: number;
}

let draft: DraftSnapshot | null = null;
/** True from the moment "Book" is tapped: a submitted order is not a draft. */
let submitted = false;
/** True while the draft card is on screen, so we don't start it twice. */
let shown = false;

const newDraftId = () => `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export const startDraftId = () => newDraftId();

/**
 * Called by the booking screens as the customer fills the form in. Cheap and
 * idempotent — safe to call on every address pick.
 */
export const rememberDraft = async (snapshot: Omit<DraftSnapshot, "touchedAt">) => {
  submitted = false;
  draft = { ...snapshot, touchedAt: Date.now() };
  await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft)).catch(() => undefined);

  // Already reminding them? Keep the card honest about what they've entered.
  if (shown && isAllowed()) {
    await updateActivity(draft.draftId, draftState(draft), {
      staleAfterSeconds: STALE_SECONDS.draft,
    });
  }
};

/** The order was submitted (or the user cleared the form): stop treating it as a draft. */
export const markDraftSubmitted = () => {
  submitted = true;
};

/** The resumed/completed draft is done with: drop the card and the stored copy. */
export const clearDraft = async (options: { endCard?: boolean } = { endCard: true }) => {
  const current = draft ?? (await loadDraft());
  draft = null;
  submitted = false;
  await AsyncStorage.removeItem(DRAFT_KEY).catch(() => undefined);
  if (options.endCard && current && shown) {
    await endActivity(current.draftId, null, 0);
  }
  shown = false;
};

export const loadDraft = async (): Promise<DraftSnapshot | null> => {
  if (draft) return draft;
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY);
    draft = raw ? (JSON.parse(raw) as DraftSnapshot) : null;
  } catch {
    draft = null;
  }
  return draft;
};

/** How much of the form is filled in — drives the progress ring on the card. */
const completion = (d: DraftSnapshot): number => {
  let filled = 0;
  if (d.pickupAddress) filled += 1;
  if (d.dropoffAddress) filled += 1;
  if (d.priceLabel) filled += 1;
  if (d.step === "confirming") filled += 1;
  return Math.min(1, filled / 4);
};

const draftAttributes = (d: DraftSnapshot): DeliveryActivityAttributes => ({
  kind: "draft",
  orderRef: d.draftId,
  trackingId: null,
  pickupAddress: d.pickupAddress || "Pickup not set",
  dropoffAddress: d.dropoffAddress || "Drop-off not set",
  stopCount: d.stopCount ?? 1,
  deliveryMode: d.deliveryMode ?? "multi_dropoff",
  deepLink: DEEP_LINKS.resumeDraft(),
  startedAt: d.touchedAt,
});

const draftState = (d: DraftSnapshot): DeliveryActivityState => {
  const detail = d.dropoffAddress
    ? `To ${String(d.dropoffAddress).split(",")[0]}${d.priceLabel ? ` · ${d.priceLabel}` : ""}`
    : "Add a drop-off to continue";
  return {
    stage: "draft",
    headline: d.step === "options" || d.step === "confirming" ? "Finish your delivery" : "Unfinished delivery",
    detail,
    priceLabel: d.priceLabel ?? null,
    draftCompletion: completion(d),
    updatedAt: Date.now(),
  };
};

/** Nothing worth reminding anyone about until at least one address is in. */
const worthReminding = (d: DraftSnapshot | null): d is DraftSnapshot =>
  !!d && !submitted && !!(d.pickupAddress || d.dropoffAddress);

/**
 * Called when the app leaves the foreground. Starts the reminder card if there
 * is an unfinished draft. Returns the draft id when a card was started.
 */
export const onAppBackgrounded = async (): Promise<string | null> => {
  const d = await loadDraft();
  if (!worthReminding(d) || shown || !isAllowed()) return null;

  const id = await startActivity(draftAttributes(d), draftState(d), STALE_SECONDS.draft);
  if (!id) return null;
  shown = true;
  console.log(`[LiveActivity] draft reminder started for ${d.draftId}`);
  return d.draftId;
};

/**
 * Called when the app comes back to the foreground. The user is here now, so
 * the reminder has done its job — the card goes away and the draft stays, in
 * case they leave again.
 */
export const onAppForegrounded = async () => {
  const d = await loadDraft();
  if (!shown || !d) return;
  await endActivity(d.draftId, null, 0);
  shown = false;
};

/**
 * The customer left the booking flow without booking (Back, or closed the
 * screen after picking an option). Shows the reminder card right away rather
 * than waiting for the app to be backgrounded.
 */
export const onDraftAbandoned = async (): Promise<string | null> => {
  if (submitted) return null;
  return onAppBackgrounded();
};

/** Is the draft card currently on screen? (Used by the delivery handover.) */
export const isDraftCardVisible = () => shown;

/** The draft id the running card uses, if any — the handover reuses it. */
export const visibleDraftId = async (): Promise<string | null> => {
  if (!shown) return null;
  const d = await loadDraft();
  return d?.draftId ?? null;
};
