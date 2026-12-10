/**
 * The TypeScript mirror of modules/pickars-live-activity/ios/PickarsDeliveryAttributes.swift.
 *
 * These three must agree key for key, or a Live Activity silently stops
 * updating (Swift's decode fails and iOS keeps the last good state):
 *   • this file                                   (app → native)
 *   • PickarsDeliveryAttributes.swift             (native + widget)
 *   • server/src/services/notification/liveActivity.service.js  (APNs push)
 */

/** Every stage one delivery walks through, draft included. */
export type DeliveryStage =
  | "draft"
  | "searching"
  | "search_timed_out"
  | "assigned"
  | "at_pickup"
  | "in_transit"
  | "arriving"
  | "delivered"
  | "cancelled";

export type ActivityKind = "draft" | "delivery";

/** Fixed for the life of the activity. */
export interface DeliveryActivityAttributes {
  kind: ActivityKind;
  /** Draft id (local uuid) or the ride's `_id`. How the server addresses pushes. */
  orderRef: string;
  trackingId?: string | null;
  pickupAddress: string;
  dropoffAddress: string;
  /** Drop-offs for multi_dropoff, pickups for multi_pickup. */
  stopCount: number;
  deliveryMode: "multi_dropoff" | "multi_pickup";
  /** pickars:// URL the card opens. */
  deepLink: string;
  /** Epoch ms. */
  startedAt: number;
}

/** The part that changes with every update. */
export interface DeliveryActivityState {
  stage: DeliveryStage;
  headline: string;
  detail: string;
  riderName?: string | null;
  riderVehicle?: string | null;
  riderPlate?: string | null;
  etaMinutes?: number | null;
  /** Epoch ms. Preferred over etaMinutes: iOS counts it down without a push. */
  etaAt?: number | null;
  priceLabel?: string | null;
  isPaid?: boolean | null;
  searchSeconds?: number | null;
  ridersNearby?: number | null;
  /** 0…1 of the booking form filled in (draft only). */
  draftCompletion?: number | null;
  /** Epoch ms. */
  updatedAt: number;
}

export interface RunningActivity {
  orderRef: string;
  kind: ActivityKind;
  stage: DeliveryStage;
  activityId: string;
}

export interface ActivityPushTokenEvent {
  orderRef: string;
  kind: ActivityKind;
  activityId: string;
  /** Hex APNs token for THIS activity (update/end only). */
  token: string;
}

export interface ActivityStateChangeEvent {
  orderRef: string;
  state: "active" | "ended" | "dismissed" | "stale" | "unknown";
}

/** How long before iOS greys the card out as "no longer current". */
export const STALE_SECONDS = {
  /** An abandoned draft is worth reminding about for two hours, no longer. */
  draft: 2 * 60 * 60,
  /** While searching we update every few seconds; 5 min of silence is a problem. */
  searching: 5 * 60,
  /** A live delivery: if neither app nor server has spoken in 15 min, say so. */
  active: 15 * 60,
} as const;
