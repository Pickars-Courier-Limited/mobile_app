# Pickars — iOS Live Activities (Lock Screen & Dynamic Island)

One card follows a package the whole way: an abandoned booking, the rider
search, then the delivery itself. iOS 16.4+ (the app's deployment target);
push-to-start needs iOS 17.2+. Needs a **new native build** — the widget
extension is created at prebuild time, so `eas update` alone cannot ship it.

## The three states

| Stage(s) | Trigger | Who drives it |
|---|---|---|
| `draft` | The customer enters a pickup/drop-off in **Send a Package** and backgrounds the app without booking | Local only (`LiveActivityBridge` on `AppState` → background). Deep link resumes the form, `staleDate` 2 h |
| `searching`, `search_timed_out` | `bookRide` succeeds in `choose_an_option` | Local; the tracking screen updates the search counter in 15 s buckets |
| `assigned`, `in_transit`, `delivered`, `cancelled` | Rider accepts / starts / ends / cancels | Both: the app while it runs (socket + REST), and the server over APNs when it doesn't |
| `at_pickup`, `arriving` | The rider's live position comes within 150 m of the pickup / 400 m of the drop-off | Server (`liveActivityTracker.service.js`), from every rider location update |

## Live ETA and proximity

The rider app posts its position while on a job; both location controllers hand
it to `liveActivityTracker.service.js`, which works out the ETA to the current
target (pickup before the parcel is collected, drop-off after) and the two
proximity stages. It emits twice:

* a **`rideEta` socket event** into the ride room — free and instant. The
  tracking screen keeps it in `liveEta`, shows it on the rider card, and feeds
  it into its own Live Activity update, so the screen and the card can never
  show different numbers;
* an **APNs push**, rationed: on a stage change immediately, on an ETA move of
  ≥ 2 min with ≥ 60 s since the last push, plus a 10-minute keep-alive.
  Everything else is dropped — a rider posting every 5 s would otherwise be
  700+ pushes a delivery, and iOS would throw most of them away.

An override is honoured only while the ride is really running, so a late
location update can't put a delivered card back into "arriving".

## The user's switch

**Settings → Deliveries → "Live delivery updates"** (`preference.ts`), default
**on**, stored on the device — a Live Activity belongs to one phone's Lock
Screen, so the choice shouldn't follow the account to another device. The row
is hidden where the OS can't show a card at all (Android, iOS < 16.1, or Live
Activities switched off for Pickars in iOS Settings).

Turning it off flips a cached flag (read synchronously by `isAllowed()` on
every start/update), ends every card on screen, and releases the server's push
tokens — without that last step the server would keep pushing and iOS would
bring the card back. `end` paths ignore the switch on purpose, so a card
raised before it was flipped can still be removed.

## Pieces

```
modules/pickars-live-activity/           local Expo module (iOS only)
  ios/PickarsDeliveryAttributes.swift    ActivityAttributes + ContentState  ← shared contract
  ios/PickarsLiveActivityModule.swift    start / update / end, token streams
targets/PickarsLiveActivity/             widget extension sources (SwiftUI)
  PickarsLiveActivityBundle.swift        @main WidgetBundle
  PickarsDeliveryLiveActivity.swift      Lock Screen card + 3 Dynamic Island presentations
plugins/withPickarsLiveActivity.js       creates + embeds the extension target at prebuild
src/services/liveActivity/
  types.ts            TS mirror of the Swift contract
  preference.ts       the user's Settings switch (device-local, default on)
  native.ts           safe wrapper (no-ops off iOS / old builds / activities disabled)
  rideState.ts        ride document → attributes + content state, deep links
  draftOrder.ts       the abandoned-draft card
  deliveryActivity.ts the delivery card: start, sync, end, reconcile, tokens
  index.ts            the only import surface for screens
src/components/app/LiveActivityBridge.tsx  mounted in _layout (iOS only)
src/services/api/liveActivity.api.ts       token registration
```

The attributes file is compiled into **both** iOS targets (the plugin copies
it into the extension), so the app and its widget can never disagree about the
payload. The server's `liveActivity.service.js` builds the same keys.

## Data model

`PickarsDeliveryAttributes` (fixed for the activity's life): `kind`
(draft/delivery), `orderRef` (ride `_id` or draft id — how the server addresses
pushes), `trackingId`, `pickupAddress`, `dropoffAddress`, `stopCount`,
`deliveryMode`, `deepLink`, `startedAt`.

`PickarsDeliveryState` (every update): `stage`, `headline`, `detail`,
`riderName` / `riderVehicle` / `riderPlate`, `etaMinutes`, `etaAt`,
`priceLabel`, `isPaid`, `searchSeconds`, `ridersNearby`, `draftCompletion`,
`updatedAt`. Everything but the stage and the two copy lines is optional, so an
old app build still renders a newer server payload.

`etaAt` is the one to set when you can: the widget counts it down with
`Text(date, style: .timer)` without a single push.

## Push tokens

| Token | From | Registered at | Lets the server |
|---|---|---|---|
| update | `activity.pushTokenUpdates` (per activity) | `POST /api/v1/notification/devices/live-activity` | update / end that card |
| push-to-start | `Activity.pushToStartTokenUpdates` (per app, iOS 17.2+) | `…/live-activity/start-token` | start a card with the app killed |

`…/live-activity/release` is called when a card is ended or dismissed, so the
server stops pushing to a card nobody can see.

## Deep links

* delivery → `pickars:///(book)/finding_rider?ride_id=<id>&from=live_activity`
* draft → `pickars:///(book)/delivery_locations?resumeDraft=1`, which restores
  the form from the stored draft **with coordinates** (an address string alone
  can't be priced).

## Update budget

iOS rations Live Activity updates (`NSSupportsLiveActivitiesFrequentUpdates`
is on, which raises but doesn't remove the limit). So:

* identical content is dropped (`sameContent` in `deliveryActivity.ts`);
* the searching counter moves in 15 s buckets, not every second;
* the ETA ticks in the widget from `etaAt`, with no push at all;
* only `assigned`, `in_transit` and `delivered` raise a banner (`alert`).

## Node version

Expo SDK 58's Metro needs Node ^22.13 (it uses `Promise.withResolvers`); the
repo pins **22.23.1** in `.node-version`, which fnm picks up on `cd`. On Node 20
`expo start` dies with `TypeError: Promise.withResolvers is not a function`.

## Testing

Live Activities do not work in Expo Go, and the Dynamic Island needs a device
with one (iPhone 14 Pro and newer). On the simulator the Lock Screen card
renders but APNs pushes do not arrive.

1. `npx expo prebuild -p ios --clean`, then build. Check `PickarsLiveActivity`
   appears as a target and is in *Embed Foundation Extensions*.
2. Enter a pickup + drop-off, background the app → reminder card; tap it →
   back on the form, filled in.
3. Book → card becomes "Finding you a rider" with the counter moving.
4. Accept from the rider app with Pickars **force-quit** → the server's
   push-to-start raises the card (iOS 17.2+); on 16.4–17.1 nothing appears
   until the app runs again, which is expected.
5. Start and end the ride → card shows "On the way", then "Delivered" and
   clears after ~5 min. Cancel → clears in 30 s.
6. While a delivery is live, watch the ETA on the rider card and on the Lock
   Screen move together; the card's countdown keeps running between pushes.
7. Settings → Deliveries → turn "Live delivery updates" off with a card up:
   the card goes immediately and no further pushes arrive. Turn it back on and
   book again — a new card appears.
8. Sign out with a card up → it disappears.

Logs: `[LiveActivity]` in the Metro/Xcode console (app) and in the server log.
