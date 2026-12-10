/**
 * Ride document → Live Activity attributes + content state.
 *
 * The stage is resolved with the SAME priority the tracking screen uses
 * (cancelled > completed > started > accepted > pairing — see
 * `resolveFlagsFromRideDoc` in src/app/(book)/finding_rider.tsx). A completed
 * ride always also has `startRide.isStarted === true`, so checking "started"
 * first would leave a delivered parcel reading "in transit" on the Lock Screen
 * forever.
 *
 * The wording matches the push copy in the server's
 * `src/config/notificationCopy.js`, so a user who sees both the banner and the
 * Live Activity isn't told two different things.
 */
import type {
  DeliveryActivityAttributes,
  DeliveryActivityState,
  DeliveryStage,
} from "./types";

/** `pickars://` deep links the activity opens. */
export const DEEP_LINKS = {
  ride: (rideId: string) => `pickars:///(book)/finding_rider?ride_id=${encodeURIComponent(rideId)}&from=live_activity`,
  resumeDraft: () => `pickars:///(book)/delivery_locations?resumeDraft=1`,
} as const;

const naira = (amount?: number | null): string | null => {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return null;
  return `₦${Math.round(value).toLocaleString("en-NG")}`;
};

/** First word, Title Case — rider names are stored however they were typed. */
const firstName = (name?: string | null) => {
  const word = String(name || "").trim().split(/\s+/)[0] || "";
  return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : "";
};

const riderLabel = (rider: any): string => {
  const name = `${firstName(rider?.firstName)} ${firstName(rider?.lastName)}`.trim() || rider?.driverName || "Your rider";
  const plate = rider?.plateNumber ? ` · ${rider.plateNumber}` : "";
  return `${name}${plate}`;
};

/** Same precedence as the tracking screen's flag resolver. */
export const stageFromRide = (ride: any): DeliveryStage => {
  if (ride?.cancelRide?.isCancelled) return "cancelled";
  if (ride?.endRide?.isEnded) return "delivered";
  if (ride?.startRide?.isStarted || ride?.status === "started" || ride?.status === "in_progress") return "in_transit";
  if (ride?.acceptRide) return "assigned";
  return "searching";
};

const dropoffAddressOf = (ride: any): string => {
  const dropoffs = Array.isArray(ride?.deliveryDropoff) ? ride.deliveryDropoff : [];
  return dropoffs[0]?.deliveryAddress || "Drop-off";
};

const pickupAddressOf = (ride: any): string => {
  const pickups = Array.isArray(ride?.pickups) && ride.pickups.length ? ride.pickups : null;
  return (pickups ? pickups[0]?.pickupAddress : ride?.pickup?.pickupAddress) || "Pickup";
};

export const attributesFromRide = (ride: any): DeliveryActivityAttributes => {
  const multiPickup = ride?.deliveryMode === "multi_pickup" && Array.isArray(ride?.pickups) && ride.pickups.length > 1;
  const rideId = String(ride?._id || "");
  return {
    kind: "delivery",
    orderRef: rideId,
    trackingId: ride?.trackingId ?? ride?.trackingCode ?? null,
    pickupAddress: pickupAddressOf(ride),
    dropoffAddress: dropoffAddressOf(ride),
    stopCount: multiPickup ? ride.pickups.length : (ride?.deliveryDropoff?.length ?? 1),
    deliveryMode: multiPickup ? "multi_pickup" : "multi_dropoff",
    deepLink: DEEP_LINKS.ride(rideId),
    startedAt: Date.parse(ride?.createdAt || "") || Date.now(),
  };
};

export interface StateExtras {
  /** Seconds the customer has been waiting (pairing timer on the ride screen). */
  searchSeconds?: number | null;
  /** How many riders the socket last reported nearby. */
  ridersNearby?: number | null;
  /** Minutes to the next milestone — from the server's `rideEta` event. */
  etaMinutes?: number | null;
  /** Local fallback once the search window elapses with nobody accepting. */
  timedOut?: boolean;
  /**
   * The two proximity stages a ride document cannot express. They come from
   * the server's `rideEta` event (it owns the rider's live position), and are
   * honoured only while the ride is actually running — so a late event can
   * never put a delivered card back into "arriving".
   */
  stageOverride?: "at_pickup" | "arriving" | null;
}

export const stateFromRide = (ride: any, extras: StateExtras = {}): DeliveryActivityState => {
  let stage = stageFromRide(ride);
  if (
    (stage === "assigned" || stage === "in_transit") &&
    (extras.stageOverride === "at_pickup" || extras.stageOverride === "arriving")
  ) {
    stage = extras.stageOverride;
  }
  if (stage === "searching" && extras.timedOut) stage = "search_timed_out";

  const rider = ride?.rider ?? null;
  const price = naira(ride?.discountedPrice ?? ride?.totalPrice);
  const isPaid = !!(ride?.paid?.isPaid || ride?.payment?.isPaid);
  const etaMinutes = extras.etaMinutes ?? null;
  const dropoff = dropoffAddressOf(ride).split(",")[0];

  const copy = (): { headline: string; detail: string } => {
    switch (stage) {
      case "searching":
        return {
          headline: "Finding you a rider",
          detail: extras.ridersNearby
            ? `${extras.ridersNearby} rider${extras.ridersNearby === 1 ? "" : "s"} nearby · ${dropoff}`
            : `Matching your delivery to ${dropoff}`,
        };
      case "search_timed_out":
        return {
          headline: "Still looking for a rider",
          detail: "Tap to keep waiting or cancel",
        };
      case "assigned":
        return {
          headline: "Rider on the way to pickup",
          detail: riderLabel(rider),
        };
      case "at_pickup":
        return {
          headline: "Rider is at your pickup",
          detail: rider ? `${riderLabel(rider)} is collecting your package` : "Your rider has arrived to collect",
        };
      case "in_transit":
        return {
          headline: `On the way to ${dropoff}`,
          detail: rider ? `${riderLabel(rider)} has your package` : "Your package is in transit",
        };
      case "arriving":
        return {
          headline: `Arriving at ${dropoff}`,
          detail: rider ? `${riderLabel(rider)} is almost there` : "Your package is almost there",
        };
      case "delivered":
        return { headline: "Package delivered", detail: "Thank you for using Pickars" };
      case "cancelled":
        return {
          headline: "Delivery cancelled",
          detail:
            ride?.cancelRide?.cancelledBy === "driver"
              ? "Your rider cancelled — you can request another"
              : "This delivery was cancelled",
        };
      default:
        return { headline: "Pickars delivery", detail: dropoff };
    }
  };

  return {
    stage,
    ...copy(),
    riderName: rider ? riderLabel(rider).split(" · ")[0] : null,
    riderVehicle: rider?.vehicleName ?? rider?.vehicleType ?? null,
    riderPlate: rider?.plateNumber ?? null,
    etaMinutes,
    etaAt: etaMinutes ? Date.now() + etaMinutes * 60_000 : null,
    priceLabel: price,
    isPaid,
    searchSeconds: stage === "searching" ? (extras.searchSeconds ?? null) : null,
    ridersNearby: extras.ridersNearby ?? null,
    draftCompletion: null,
    updatedAt: Date.now(),
  };
};

/**
 * Stage changes worth a heads-up banner on top of the silent card update.
 * Everything else updates quietly — a Live Activity that buzzes on every
 * socket event is worse than no Live Activity.
 */
export const ALERTING_STAGES: Partial<Record<DeliveryStage, { title: string; body: string }>> = {
  assigned: { title: "Rider On The Way 🛵", body: "A rider accepted your delivery and is heading to the pickup." },
  at_pickup: { title: "Rider At Pickup 📍", body: "Your rider has arrived to collect the package." },
  in_transit: { title: "Package Picked Up 📦", body: "Your package is on the way to the drop-off." },
  arriving: { title: "Almost There 📦", body: "Your rider is arriving at the drop-off." },
  delivered: { title: "Delivered ✅", body: "Your package has been delivered." },
};
