/**
 * iOS Live Activities for the delivery flow. Public surface — screens and
 * components import from here, never from the files beneath.
 *
 *   Draft (local):     rememberDraft / markDraftSubmitted / clearDraft
 *   Delivery (live):   onOrderSubmitted / syncFromRide / finish / reconcile
 *   Lifecycle:         attachTokenListeners / endEverything
 *   User's switch:     useLiveActivitySetting / isLiveActivityEnabled (Settings)
 *
 * Every one of these is a safe no-op on Android and on iOS builds without the
 * widget extension, so callers need no platform checks.
 */
export {
  attachTokenListeners,
  endEverything,
  finish,
  onOrderSubmitted,
  reconcile,
  syncFromRide,
} from "./deliveryActivity";

export {
  clearDraft,
  isDraftCardVisible,
  loadDraft,
  markDraftSubmitted,
  onAppBackgrounded,
  onDraftAbandoned,
  onAppForegrounded,
  rememberDraft,
  startDraftId,
  type DraftSnapshot,
} from "./draftOrder";

export { DEEP_LINKS, stageFromRide, stateFromRide } from "./rideState";

/** Dev-only: walks the card through every stage with sample data. */
export { runPreview, stopPreview } from "./devPreview";
export { isAllowed, isSupported, supportsPushToStart } from "./native";
export {
  LIVE_ACTIVITY_DEFAULT,
  isLiveActivityEnabled,
  loadLiveActivityPreference,
  setLiveActivityEnabled,
  useLiveActivitySetting,
} from "./preference";
export type { DeliveryActivityState, DeliveryStage } from "./types";
