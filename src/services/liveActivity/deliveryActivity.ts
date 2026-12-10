/**
 * The delivery Live Activity: "Finding a rider" through to "Delivered".
 *
 * Who calls what
 * --------------
 *   choose_an_option  → `onOrderSubmitted(ride)`   (searching starts)
 *   finding_rider     → `syncFromRide(ride, …)`    (every REST fetch + socket event)
 *   finding_rider     → `finish(rideId, …)`        (cancel / complete / leave)
 *   LiveActivityBridge→ `reconcile(rides)`         (cold start: cards may outlive the app)
 *
 * In-app updates and server pushes both end up here conceptually: the app
 * updates the card while it is running, and the server pushes the same
 * ContentState over APNs when it isn't (rider accepted while the phone was in
 * a pocket). `updateActivity` is a no-op when iOS has already ended the card,
 * so the two paths never fight.
 *
 * Every update is deduplicated on the rendered content: the tracking screen
 * re-fetches the ride on focus, on pull-to-refresh and on several socket
 * events, and pushing an identical ContentState burns the system's Live
 * Activity update budget for nothing.
 */
import { AppState } from "react-native";
import { liveActivityApi } from "@/services/api/liveActivity.api";
import {
  endActivity,
  endAllActivities,
  getRunningActivities,
  isAllowed,
  isSupported,
  observePushToStartToken,
  onActivityStateChange,
  onPushToStartToken,
  onPushToken,
  startActivity,
  updateActivity,
} from "./native";
import { ALERTING_STAGES, attributesFromRide, stateFromRide, type StateExtras } from "./rideState";
import { STALE_SECONDS, type DeliveryActivityState, type DeliveryStage } from "./types";
import { clearDraft, markDraftSubmitted, visibleDraftId } from "./draftOrder";
import { setLiveActivityTeardown } from "./preference";

/** Last state we rendered per ride, for dedup + "did the stage change?" alerts. */
const rendered = new Map<string, DeliveryActivityState>();
/** Rides whose card we started in this process, so we know what to end. */
const live = new Set<string>();
let listenersAttached = false;

const environment = (): "development" | "production" => (__DEV__ ? "development" : "production");

const sameContent = (a: DeliveryActivityState | undefined, b: DeliveryActivityState): boolean => {
  if (!a) return false;
  return (
    a.stage === b.stage &&
    a.headline === b.headline &&
    a.detail === b.detail &&
    a.etaMinutes === b.etaMinutes &&
    a.riderName === b.riderName &&
    a.priceLabel === b.priceLabel &&
    a.isPaid === b.isPaid &&
    a.ridersNearby === b.ridersNearby &&
    // While searching, the seconds counter is the whole point of the card.
    (b.stage !== "searching" || a.searchSeconds === b.searchSeconds)
  );
};

const staleFor = (stage: DeliveryStage): number =>
  stage === "searching" || stage === "search_timed_out" ? STALE_SECONDS.searching : STALE_SECONDS.active;

/**
 * Starts the APNs token plumbing. Called once from the bridge component:
 *   • per-activity update tokens → uploaded against their ride id
 *   • push-to-start token (iOS 17.2+) → uploaded once, so the server can raise
 *     a card for a ride even when the app never ran
 *   • dismissal → tell the server to stop pushing to a card nobody can see
 */
export const attachTokenListeners = () => {
  if (listenersAttached || !isSupported()) return;
  listenersAttached = true;

  // Settings → "Live delivery updates" off: clear the cards and release the
  // server's tokens. Registered here so preference.ts needs no native import.
  setLiveActivityTeardown(async () => {
    const refs = getRunningActivities().map((a) => a.orderRef);
    await endAllActivities();
    live.clear();
    rendered.clear();
    await Promise.all(refs.map((ref) => liveActivityApi.releaseToken(ref).catch(() => undefined)));
    console.log(`[LiveActivity] switched off — cleared ${refs.length} card(s)`);
  });

  onPushToken(({ orderRef, kind, token }) => {
    liveActivityApi
      .registerToken({ orderRef, kind, token, environment: environment() })
      .then(() => console.log(`[LiveActivity] update token registered for ${orderRef}`))
      .catch((e) => console.log("[LiveActivity] token upload failed:", e?.message));
  });

  if (observePushToStartToken()) {
    onPushToStartToken(({ token }) => {
      liveActivityApi
        .registerStartToken({ token, environment: environment() })
        .then(() => console.log("[LiveActivity] push-to-start token registered"))
        .catch((e) => console.log("[LiveActivity] start-token upload failed:", e?.message));
    });
  }

  onActivityStateChange(({ orderRef, state }) => {
    if (state === "dismissed" || state === "ended") {
      live.delete(orderRef);
      rendered.delete(orderRef);
      liveActivityApi.releaseToken(orderRef).catch(() => undefined);
    }
  });
};

/**
 * The delivery request was accepted by the server. Ends the draft reminder (if
 * one is up) and raises the "Finding you a rider" card.
 */
export const onOrderSubmitted = async (ride: any): Promise<void> => {
  markDraftSubmitted();
  if (!isAllowed() || !ride?._id) {
    await clearDraft();
    return;
  }

  const draftId = await visibleDraftId();
  if (draftId) await endActivity(draftId, null, 0);
  await clearDraft({ endCard: false });

  const rideId = String(ride._id);
  const state = stateFromRide(ride, { searchSeconds: 0 });
  const id = await startActivity(attributesFromRide(ride), state, STALE_SECONDS.searching);
  if (!id) return;
  live.add(rideId);
  rendered.set(rideId, state);
  console.log(`[LiveActivity] delivery card started for ride ${rideId}`);
};

/**
 * Pushes the current ride state onto the card, starting one if it isn't up yet
 * (the ride may have been opened from history or a push, not from booking).
 *
 * Call it as often as you like: identical content is dropped.
 */
export const syncFromRide = async (ride: any, extras: StateExtras = {}): Promise<void> => {
  if (!isAllowed() || !ride?._id) return;
  const rideId = String(ride._id);
  const state = stateFromRide(ride, extras);

  // Finished rides get the closing treatment, not an update.
  if (state.stage === "delivered" || state.stage === "cancelled") {
    await finish(rideId, state);
    return;
  }

  const previous = rendered.get(rideId);
  if (sameContent(previous, state)) return;

  const running = live.has(rideId) || getRunningActivities().some((a) => a.orderRef === rideId);
  if (!running) {
    // Don't raise a card for a ride the user is only browsing in history.
    if (AppState.currentState !== "active") return;
    const id = await startActivity(attributesFromRide(ride), state, staleFor(state.stage));
    if (!id) return;
    live.add(rideId);
    rendered.set(rideId, state);
    return;
  }

  // Alert (banner) only on a real stage change into a milestone.
  const alert = previous && previous.stage !== state.stage ? ALERTING_STAGES[state.stage] : undefined;
  const ok = await updateActivity(rideId, state, { staleAfterSeconds: staleFor(state.stage), alert });
  if (ok) rendered.set(rideId, state);
};

/**
 * Ends the card. `finalState` is shown for a short while so the Lock Screen
 * closes on "Delivered" rather than the card vanishing mid-delivery; a
 * cancellation clears faster.
 */
export const finish = async (rideId: string, finalState?: DeliveryActivityState | null): Promise<void> => {
  const ref = String(rideId);
  if (!live.has(ref) && !getRunningActivities().some((a) => a.orderRef === ref)) return;
  const dismissAfter = finalState?.stage === "cancelled" ? 30 : 5 * 60;
  await endActivity(ref, finalState ?? null, dismissAfter);
  live.delete(ref);
  rendered.delete(ref);
  liveActivityApi.releaseToken(ref).catch(() => undefined);
  console.log(`[LiveActivity] delivery card ended for ride ${ref}`);
};

/**
 * Cold start / resume: a Live Activity can outlive the process, so the app may
 * find cards on screen for rides it knows nothing about. Any card whose ride
 * is no longer ongoing is ended; ongoing ones are re-synced (and re-observed,
 * so their push token keeps reaching the server).
 *
 * @param ongoing the customer's ongoing rides, as the rides slice has them
 */
export const reconcile = async (ongoing: any[]): Promise<void> => {
  // Capability only, not the switch: with the switch off there is nothing to
  // start, but a card left over from before it was flipped must still be
  // cleaned up here.
  if (!isSupported()) return;
  const cards = getRunningActivities().filter((a) => a.kind === "delivery");
  const byId = new Map(ongoing.filter((r) => r?._id).map((r) => [String(r._id), r]));

  // Ongoing rides with no card (app was killed, phone restarted, iOS removed
  // it): bring the card back. syncFromRide starts one when it's missing.
  const onScreen = new Set(cards.map((c) => c.orderRef));
  for (const [rideId, ride] of byId) {
    if (!onScreen.has(rideId)) await syncFromRide(ride).catch(() => undefined);
  }

  for (const card of cards) {
    const ride = byId.get(card.orderRef);
    if (!ride) {
      await endActivity(card.orderRef, null, 0);
      live.delete(card.orderRef);
      liveActivityApi.releaseToken(card.orderRef).catch(() => undefined);
      continue;
    }
    live.add(card.orderRef);
    await syncFromRide(ride);
  }
};

/** Sign-out: no trace of this account's deliveries on the Lock Screen. */
export const endEverything = async () => {
  const ended = await endAllActivities();
  live.clear();
  rendered.clear();
  if (ended) console.log(`[LiveActivity] ended ${ended} activity(ies) on sign-out`);
};
