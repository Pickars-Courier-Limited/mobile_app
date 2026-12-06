# App refactor notes

No screen, style, layout or visual behaviour was changed. Route files under `src/app` are untouched apart from import lines and the removal of unused imports/dead code.

## Removed
Files: `src/api/Riders/ridersSlice.js` (rider-app slice using `localStorage`, unused), `src/api/handleUnauthorizedError.ts`, `src/components/modals/BookingModal.tsx`, `src/components/modals/ModalReuse.tsx` (imported a non-existent module), `src/components/buttons/Gradientctabutton.tsx`, `src/components/cards/StatusMessages.tsx`, `src/components/templates/home/HomePageHeader.tsx`, `src/components/templates/home/HomePageSidebarModal.tsx`, `src/components/animations/AnimatedRiderMap.tsx` (only referenced in commented-out JSX), `src/setupWeb.js`, `src/global.css`, `withFirebaseNoSpm.js` (not in app.json plugins), `scripts/reset-project.js` (Expo template), `dist/` (build output).

Code: `getAuthHeaders` (read a legacy `accessToken` key nothing writes), unused `deleteItem` in authStorage, `handleStartCall` (messages), `handleConfirmBooking` + `BookingDetails` + booking-modal state (home), duplicate `WEB_BASE_URL` (profile), unused constants (`MONO`, `RADIUS`, `SCREEN_WIDTH`, `SCREEN_HEIGHT`) and unused imports in onboarding, otp, messages, settings, delivery_locations, _layout, RoundedButton, Toast, ToastContext, GooglePlacesResultsList, Sidebardrawer.

Assets: `assets/expo.icon/`, `assets/fonts/Livvic/` (16 files), 12 unused Lufga variants (only Black, Bold, Light, Medium, Regular, SemiBold are loaded), `assets/images/tabIcons/` and 18 unused images (react-logo×3, expo-logo, expo-badge×2, android-icon×3, favicon, splash-icon, icon-1, icon-2, icons, iconss, loadingimage, logo-glow, tutorial-web). Remaining: `icon.png`, `rider.png`.

Dependencies: install, npm, location, uuid, react-native-uuid, lottie-react-native, @expo/ui, expo-maps, expo-image-picker, expo-clipboard, expo-crypto, expo-glass-effect, @react-native-community/datetimepicker, react-native-voip-push-notification. Removing native modules means you need a fresh dev-client / EAS build.

## State fixes
- Each slice used `action.type.endsWith("/pending")`, so *any* request in the app flipped the auth, user and ride loading flags at once. Matchers are now scoped per slice.
- The messages slice was never added to the store; it is now mounted as `messages`.
- The auth `logout` reducer wrote to storage inside the reducer; it is pure now.
- Store keys renamed `authReducer/userReducer/riderReducer` → `auth/user/rides/messages` (only selectors read them).
- Typing: `ResendOtpResponse.attemptsLeft`, `RideMessagesResponse`, `BookingResponse.rideRequest/success` now match what the screens read. Remaining `tsc` errors (34, down from 41) are pre-existing component prop/ref typings in screen files.

## Update — session, push notifications, admin panel
- `config/env.ts`: in development the API URL is now derived from Metro's host (port 5200), so the phone always reaches your Mac; override with `EXPO_PUBLIC_API_URL`.
- Auto-logout: expired/malformed tokens are rejected on launch and before each request; any 401 clears SecureStore + AsyncStorage, resets Redux (`resetSession`) and routes to `/(auth)/login`. Fixed the `POP_TO_TOP was not handled` error (logout ran twice and called `dismissAll()` with nothing to dismiss).
- Push: `services/push/pushNotifications.ts` registers the device anonymously on launch, links it to the user on login (and on launch while logged in), and unlinks on logout. The per-screen registration in `home.tsx` was removed.
- Admin: `components/admin/AdminPushPanel.tsx` appears on the Profile page for the three admin emails (`config/admins.ts`).
- `(sidebar)/notifications.tsx` was an empty file (missing default export) — it now redirects to Profile.
- Tapping a ride-chat push (`data.type === "ride_chat"`) opens `/(book)/messages` for that ride, including from a cold start.

## Update — chat photos and in-app calling
- **Chat photos:** camera button in the ride chat → Take photo / Choose from library → photo shows immediately with an upload spinner, sends when uploaded, tap to view full screen (pinch-zoom on iOS), tap a failed photo to retry.
- **Call choice:** the ride's call button opens **Call in app** / **Call phone number** (`tel:`). Drop-off receivers (not app users) are dialled directly.
- **In-app calls:** `contexts/CallContext.tsx` (state machine) + `components/call/CallScreen.tsx` (UI) + `services/call/*` (WebRTC peer, ringtone/ringback/vibration, speaker routing). Incoming screen with ringtone and vibration, outgoing ringing, connecting, live timer, mute, speaker/earpiece, end; clear end messages (declined, no answer, busy, ride ended, connection lost…).
- **TURN (recommended for production):** set `EXPO_PUBLIC_TURN_URL`, `EXPO_PUBLIC_TURN_USERNAME`, `EXPO_PUBLIC_TURN_CREDENTIAL`. Without TURN, calls between some mobile networks connect but carry no audio.
- **New native modules:** `react-native-incall-manager`, `expo-image-picker` (+ mic/camera/photo permissions, iOS background audio) → **a new dev build is required**.
- Foreground push display handler added (`services/push/notificationHandler.ts`).
