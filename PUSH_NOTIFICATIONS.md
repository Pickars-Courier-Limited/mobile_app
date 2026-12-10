# Pickars — calls, notifications & deep links

Applies to: pickars-server, pickars-app (customer), pickars-drivers (rider).
These features need a **new native build** (`eas build` / `npx expo run:ios|android`).
They do not work in Expo Go.

## How an incoming call rings (native call UI only, never a banner)

| Callee state | iOS | Android |
|---|---|---|
| App open (foreground) | **VoIP push → CallKit rings** (every iOS call rings through VoIP). The in-app screen shows the call without its own ringtone; it rings itself only if CallKit doesn't get the call within 4 s (no VoIP token, push failed). Going to the background mid-ring reuses the same VoIP push. | In-app ringing screen from the live Socket.IO `call:incoming` event. No push is sent. |
| Background / locked / killed | APNs **VoIP push** (`apns-push-type: voip`, priority 10) sent straight to Apple with `TEAM_ID` + `KEY_ID`/`BUNDLE_ID`/`APN_KEY_PATH` (riders: `DRIVER_*`). PushKit wakes the app; native code reports it to **CallKit** right away, so the system incoming-call screen appears (lock screen too). **No Expo push for the ring.** | High-priority **data-only** Expo/FCM push (no title/body, so Android shows no banner). The background task shows the **Notifee full-screen call UI** on `incoming_calls_fullscreen` (`fullScreenAction`, category CALL, looping ringtone, Accept/Decline, over the lock screen) and registers the call with **react-native-callkeep** (self-managed ConnectionService). |
| Nobody answers | One normal **"Missed call"** push (`missed_calls` channel) | Same |
| Caller hangs up / answered elsewhere / timeout | Silent `call_ended` push + socket event → CallKit / full-screen UI removed | Same |

Notes:
* iOS rings only through VoIP. If an iPhone has no VoIP token yet (old build, or the user hasn't opened the new build while logged in), it won't ring in the background; the server logs `no iOS VoIP device reached` and the caller sees "no answer" → missed-call push.
* Legacy tokens with no platform get the data-only push (silent on iOS, full-screen on Android).
* When the app is opened while ringing, the native UI is dismissed and the in-app screen takes over (one ringtone only).

## Deep links from notification taps

* Chat push → that ride's chat; the tapped message is scrolled to and flashed.
* Missed-call push → customer: ride screen; rider: Ride details.
* Ringing call tap → app opens on the call screen; if the call already ended, it routes as a missed call.
* Works from foreground, background and cold start. Navigation waits until login is restored and the navigator is mounted; duplicate taps are ignored.
* Chat banners are hidden while that chat is open.

## Admin: in-app call switches

Profile → **Admin · In-app calls** (only ikennaibenemee@gmail.com and
ibeneme@boringthinkers.com see it; the server re-checks the email).

* Two switches: **Android** and **iOS**. Default: both on (everyone sees "Call in app").
* When a platform is off, users on that platform only get "Call phone number", and the server refuses `call:start` from that platform (`CALLS_DISABLED`).
* Takes effect within ~15 seconds (apps refresh when they return to the foreground).
* API: `GET /api/v1/app-settings` (public), `GET /api/v1/app-settings/admin`, `PUT /api/v1/app-settings/in-app-calls { android?: bool, ios?: bool }`.

## One-time setup you must do

### Server env (all iOS pushes)
One APNs key for **both** apps and **all** iOS pushes (VoIP call rings, alerts, silent). Android stays on Expo.

```
TEAM_ID=N2D98T6FJ5
APNS_KEY_ID=JVCUS7B7DJ                      # must match the file name below
APNS_KEY_PATH=certs/AuthKey_JVCUS7B7DJ.p8
BUNDLE_ID=com.pickars.app                   # customer topic (+ .voip)
DRIVER_BUNDLE_ID=com.pickarsdrivers.app     # rider topic (+ .voip)
```
* The key ID **must** be the one in the file name (`AuthKey_<KEY_ID>.p8`). A mismatch makes Apple answer `403 InvalidProviderToken`. The server now detects this, logs `❌ … Fix your .env`, and uses the ID from the file name.
* At startup the server asks Apple whether each key is accepted (sandbox + production, both apps) and prints an `[APNs] key check:` table. If a key is rejected, it automatically uses another key it knows (`KEY_ID`/`APN_KEY_PATH`, `DRIVER_KEY_ID`/`DRIVER_APN_KEY_PATH` if still set).
* If a VoIP ring still can't reach an iPhone, the server sends a loud time-sensitive ringing notification instead (`[call] … → sending ringing notification fallback`).

**How routing works** (`src/services/notification/pushRouter.js`): every send site still builds normal Expo messages. For each message, if the device is an iOS build that registered its native Apple token, it goes to APNs (`apns-push-type: alert`, or `background` with priority 5 for data-only pushes). Otherwise it goes through Expo. If Apple rejects an iOS push, that message falls back to Expo automatically, so older app builds keep getting notifications. Logs: `[Push] sent N: X via APNs (iOS), Y via Expo`.

The apps send `apnsToken` + `apnsEnvironment` with `devices/register`, `devices/link` and `devices/rider-link` (stored in the `ApnsDevice` collection, keyed by Expo token). The VoIP token is uploaded separately (`devices/voip`, `devices/voip-rider`).

### Apple
* App IDs (both apps): enable **Push Notifications**. Time Sensitive Notifications is set in `app.json` entitlements.
* Expo push credentials: `eas credentials` (unchanged).
* Background modes (in app.json): remote-notification, audio, voip.

### Android
* Firebase / FCM credentials uploaded to EAS (unchanged).
* Android 14+: Google Play only lets **calling apps** use full-screen intents by default. If Play doesn't grant it, Android shows a heads-up ringing notification instead (Accept/Decline still work). Declare the full-screen intent use in the Play Console declaration form.
* Users can turn off the "Incoming calls" channel in system settings; it uses `bypassDnd`, but Do Not Disturb may still mute it depending on the user's DND exceptions.
* **Killed app:** the entry file is `index.js` (not `expo-router/entry`). On Android it loads `src/services/push/notificationHandler` first, so the background notification task and Notifee's background handler exist when FCM boots the JS headless (no React tree, so `src/app/_layout.tsx` is never evaluated). Don't move those registrations back into a layout or component.
* **Backgrounded app with a live socket:** `call:incoming` shows the full-screen UI directly; the FCM push for the same call is ignored (deduped by call id).
* **Ring length:** the Android push carries `ringMs` (relative), so a phone clock that runs ahead can't make the call look expired. iOS payloads don't have it.
* **Lock screen:** while a call is in progress, `modules/pickars-call-android` keeps MainActivity over the lock screen, even after the app has dismissed the ringing notification.
* **Customer prompts** (`AndroidCallReadiness`, signed in only): "Full screen notifications" (Android 14+) and battery optimisation / OEM auto-start (Tecno, Infinix, Xiaomi…). Without these, calls can't wake the screen, or FCM never reaches a closed app.

### Lockfiles
`package.json` changed: run `npm install` in each app, then rebuild.

## Native pieces added
* `plugins/withPickarsCallKit.js` (both apps): adds `PickarsVoipBootstrap.m`, which registers for PushKit at launch and reports every VoIP push to CallKit right away. iOS 13+ requires that, or it terminates the app. AppDelegate is not edited.
* `react-native-callkeep` and `react-native-voip-push-notification`: iOS only (Android linking disabled in `react-native.config.js`).
* `@notifee/react-native`: Android full-screen call notification.
* `plugins/withPickarsCallKit.js` → `MainActivity.kt` (marker `// pickars-call-lockscreen`): the app may show over the lock screen and turn the screen on **only while** a Pickars call notification is active (`incoming_calls_fullscreen`, `incoming_calls` or `pickars_ongoing_call`). Accept from a locked phone opens straight into the in-app call; at any other time the app never shows over the lock screen.
* Android back on the incoming-call screen no longer declines the call (Accept / Decline only); during a call it minimises to the call pill.
* `src/services/calls/nativeCallUI.ts`: connects CallKit and Notifee to the in-app call (Answer → auto-accept, red button → hang up or decline, audio session → WebRTC).

## Known limits / please test on real devices
* VoIP and CallKit cannot be tested on the iOS Simulator. Use a physical iPhone and a development build with the APNs env set.
* iOS force-quit + no VoIP setup: the fallback notification still shows, but silent `call_ended` pushes are not delivered to a force-quit app, so a stale ringing notification can stay until it expires (45 s TTL).
* If the app answered on CallKit but the socket can't reconnect within the ring window, the call fails as "no longer available".
* Test checklist: ring in foreground/background/locked/killed on both platforms; decline from lock screen; caller cancels while ringing; answer on one device while another rings; tap chat push from killed state; toggle each platform switch off/on.

## Debugging iOS calls (console tracing)

Filter logs by these prefixes:

| Where | Prefix | What you'll see |
|---|---|---|
| Server startup | `[APNs VoIP]` | `customer: ready ✅ … topic=com.pickars.app.voip` / `rider: DISABLED ❌ missing DRIVER_APN_KEY_PATH (file … not found)` |
| Server, token upload | `[APNs VoIP]` | `POST /api/v1/notification/devices/voip(-rider) from …` then `saved ✅ token … env=development\|production` |
| Server, each ring | `[call]` + `[APNs VoIP]` | recipient, `voipToken = null` if none stored, host (`api.sandbox.push.apple.com` / `api.push.apple.com`), `apns-topic`, then `Apple → HTTP 200` or the exact status + JSON (`BadDeviceToken`, `DeviceTokenNotForTopic`, `InvalidProviderToken`, `ExpiredProviderToken` …) with a plain-English hint |
| Xcode console (native) | `[PickarsVoIP]` | PKPushRegistry start, token received, VoIP push received → reported to CallKit (works on killed launch before JS) |
| Metro / app | `[VoIP]` | `register → token …`, upload + server response, `notification (VoIP push) received` |
| Metro / app | `[CallKit]` | `setup() done`, `answerCall`, `endCall`, `didPerformSetMutedCallAction`, `didActivateAudioSession`, outgoing `startCall` / `connected`, `reportEndCall` |
| Metro / app | `[Call]` | call start/incoming/accepted/connected/ended with reason |

APNs environment: development builds (`__DEV__`, Xcode / EAS development) register **sandbox** tokens; TestFlight / App Store register **production**. If Apple answers `BadDeviceToken`, the server retries once on the other host and remembers the one that worked.

### How a native iOS call works now
* **Incoming:** VoIP push → native `PickarsVoipBootstrap.m` reports to CallKit immediately (lock screen / background / killed). JS then checks CallKit and only calls `RNCallKeep.displayIncomingCall` if the native path somehow missed it.
* **Outgoing:** after the server accepts `call:start`, the caller registers the call with CallKit (`RNCallKeep.startCall`), so you get the green status bar, Recents and Bluetooth buttons. You hear the ringback tone (InCallManager `_DTMF_`) until the callee answers; on connect, `reportConnectedOutgoingCallWithUUID` is called.
* **Audio:** CallKit activates the audio session → `didActivateAudioSession` → WebRTC `RTCAudioSession.audioSessionDidActivate`. InCallManager uses PlayAndRecord with Bluetooth allowed. It starts on the earpiece, and the speaker button routes to the speaker.
* **Mute:** the in-app mute and CallKit's mute button stay in sync both ways.
* CallKit settings: appName "Pickars", supportsVideo false, includesCallsInRecents true, ringtone `ringtone.wav` (bundled into the iOS app by the expo-notifications plugin; check it's in *Copy Bundle Resources* after prebuild).
* Info.plist `UIBackgroundModes`: voip, audio, remote-notification (plus fetch). No AppDelegate edits are needed: the bootstrap class wires PushKit itself.
