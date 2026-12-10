# Releasing Pickars (store builds + over-the-air updates)

## How it fits together

| | What it is | When |
|---|---|---|
| **Store build** | `eas build` → App Store / Play Store | Native changes: new native module, permissions, `app.json` plugins/icons, Expo SDK upgrade |
| **OTA update** | `eas update` → phones download new JS/images | Everything else (screens, logic, text, styles) |

- `app.json` → `"version": "32.0.0"` and `"runtimeVersion": { "policy": "appVersion" }`.
  An OTA update only reaches builds with the **same version**, so an update made
  for 32.0.0 can never land on a 31.x build that lacks its native code.
- Build profiles in `eas.json` set the channel: `production` builds listen to the
  `production` channel, `preview` builds to `preview`.
- Build/version numbers are managed by EAS (`appVersionSource: remote`,
  `autoIncrement: true` on production), so every store build gets a fresh
  build number automatically.
- In the app (`src/services/updates/useOtaUpdates.ts`): at launch it checks,
  downloads and restarts straight away if the update is ready within ~8 s;
  slower downloads are applied the next time the app comes back after 5+ min
  in the background, or at the next launch — never in the middle of a booking.

## 1. Ship the current build (32.0.0)

```bash
npm i -g eas-cli          # once
eas login                 # once (boring-thinkers account)

npm run release:ios       # production build + auto-submit to App Store Connect
npm run release:android   # production build + auto-submit to Play Console
```

After the stores approve 32.0.0, set on the server (Render → Environment):

```
APP_LATEST_VERSION_IOS=32.0.0
APP_LATEST_VERSION_ANDROID=32.0.0
# optional — force everyone below a version to update:
# APP_MIN_VERSION_IOS=32.0.0
# APP_MIN_VERSION_ANDROID=32.0.0
```

Older apps then show the "update available" prompt (forced below the minimum).
Don't raise these before the store approves, or users are sent to a store page
that doesn't have the new version yet.

## 2. Ship a JS fix over the air (no store review)

```bash
npm run ota -- "Fix pickup search on Android"
npm run ota:list          # see what's live
npm run ota:rollback      # undo the last update if something's wrong
```

`npm run ota` publishes to the `production` channel for iOS and Android and
pins the API URL to production. Test first with `npm run ota:preview -- "msg"`
on a preview build if you like.

## 3. When you need a NEW store build instead

Bump `"version"` in `app.json` (32.0.0 → 33.0.0) whenever the native side
changes, then run step 1 again. OTA updates published after that go to 33.0.0
builds only.

## Google keys

- Places autocomplete, current-location names and route lines go through the
  Pickars server (`/api/v1/places/...`) — the app has no key for them. Set
  `GOOGLE_MAPS_API_KEY` on the server (a key with Places API, Geocoding API and
  Directions API enabled).
- The map itself (react-native-maps) still needs the platform key in `app.json`
  (native SDKs can't fetch it at runtime). In Google Cloud restrict that key to
  **Maps SDK for Android + Maps SDK for iOS** with application restrictions
  (Android: `com.pickars.app` + SHA-1 of the Play signing cert; iOS:
  `com.pickars.app`), so a copy taken from the app can't run up Places bills.
