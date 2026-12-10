/**
 * Dev-only walk-through of the Live Activity.
 *
 * The real card is driven by a booking, a rider accepting and the server
 * pushing stage changes — none of which you can produce on demand while
 * working on the widget's layout. This plays the whole sequence against
 * sample data so the Lock Screen card and the Dynamic Island can be checked
 * in seconds, on a simulator, with no account and no server.
 *
 * Stripped from release builds: every entry point is behind `__DEV__`, and the
 * Settings row that calls it is too.
 */
import {
  endActivity,
  isSupported,
  startActivity,
  updateActivity,
} from "./native";
import { STALE_SECONDS } from "./types";
import type { DeliveryActivityAttributes, DeliveryActivityState } from "./types";

/** `updatedAt` is stamped when a frame is sent, not when it was written. */
type Frame = Omit<DeliveryActivityState, "updatedAt">;
const now = (frame: Frame): DeliveryActivityState => ({ ...frame, updatedAt: Date.now() });

const PREVIEW_REF = "preview-delivery";

const ATTRIBUTES: DeliveryActivityAttributes = {
  kind: "delivery",
  orderRef: PREVIEW_REF,
  trackingId: "PK-7A9X2M",
  pickupAddress: "14 Admiralty Way, Lekki Phase 1",
  dropoffAddress: "12 Olu Road, Ikeja GRA",
  stopCount: 1,
  deliveryMode: "multi_dropoff",
  deepLink: "pickars:///(book)/finding_rider?from=live_activity",
  startedAt: Date.now(),
};

const minutesFromNow = (m: number) => Date.now() + m * 60 * 1000;

/** The sequence a real delivery walks, with the waits compressed. */
const SCRIPT: {
  after: number;
  state: Frame;
  alert?: { title: string; body: string };
}[] = [
  {
    after: 4000,
    state: {
      stage: "searching",
      headline: "Finding you a rider",
      detail: "14 Admiralty Way → 12 Olu Road",
      searchSeconds: 15,
      ridersNearby: 4,
      priceLabel: "₦6,500",
    },
  },
  {
    after: 4000,
    alert: { title: "Rider found", body: "Ada Obi is on the way to your pickup" },
    state: {
      stage: "assigned",
      headline: "Rider on the way to pickup",
      detail: "Ada Obi · AKW-221",
      riderName: "Ada Obi",
      riderVehicle: "Bajaj Boxer",
      riderPlate: "AKW-221",
      etaAt: minutesFromNow(7),
      etaMinutes: 7,
      priceLabel: "₦6,500",
    },
  },
  {
    after: 5000,
    alert: { title: "Rider has arrived", body: "Ada Obi is at your pickup" },
    state: {
      stage: "at_pickup",
      headline: "Rider is at your pickup",
      detail: "Hand over your package",
      riderName: "Ada Obi",
      riderPlate: "AKW-221",
      priceLabel: "₦6,500",
    },
  },
  {
    after: 5000,
    alert: { title: "On the way", body: "Your package is in transit" },
    state: {
      stage: "in_transit",
      headline: "Package in transit",
      detail: "Heading to 12 Olu Road",
      riderName: "Ada Obi",
      riderPlate: "AKW-221",
      etaAt: minutesFromNow(12),
      etaMinutes: 12,
      priceLabel: "₦6,500",
    },
  },
  {
    after: 5000,
    state: {
      stage: "arriving",
      headline: "Arriving at 12 Olu Road",
      detail: "Ada Obi · AKW-221",
      riderName: "Ada Obi",
      riderPlate: "AKW-221",
      etaAt: minutesFromNow(1),
      etaMinutes: 1,
      priceLabel: "₦6,500",
    },
  },
];

const FINAL: Frame = {
  stage: "delivered",
  headline: "Delivered",
  detail: "12 Olu Road · thank you",
  priceLabel: "₦6,500",
  isPaid: true,
};

let timers: ReturnType<typeof setTimeout>[] = [];

/** Cancels a run in progress and takes the preview card off the screen. */
export const stopPreview = async (): Promise<void> => {
  timers.forEach(clearTimeout);
  timers = [];
  await endActivity(PREVIEW_REF, null, 0);
};

/**
 * Starts the preview. Returns false when the build has no widget extension,
 * which is the usual reason nothing appears.
 */
export const runPreview = async (): Promise<boolean> => {
  if (!__DEV__) return false;
  if (!isSupported()) return false;

  await stopPreview();

  const started = await startActivity(
    ATTRIBUTES,
    now({
      stage: "draft",
      headline: "Finish your delivery",
      detail: "14 Admiralty Way → 12 Olu Road",
      draftCompletion: 0.6,
      priceLabel: "₦6,500",
    }),
    STALE_SECONDS.draft
  );
  if (!started) return false;

  let elapsed = 0;
  SCRIPT.forEach(({ after, state, alert }) => {
    elapsed += after;
    timers.push(
      setTimeout(() => {
        updateActivity(PREVIEW_REF, now(state), {
          staleAfterSeconds:
            state.stage === "searching" ? STALE_SECONDS.searching : STALE_SECONDS.active,
          alert,
        }).catch(() => undefined);
      }, elapsed)
    );
  });

  // End it the way a real delivery ends: a final frame, then dismissal.
  elapsed += 5000;
  timers.push(
    setTimeout(() => {
      endActivity(PREVIEW_REF, now(FINAL), 60).catch(() => undefined);
    }, elapsed)
  );

  return true;
};
