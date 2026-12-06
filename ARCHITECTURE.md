# Pickars app — architecture

Screens and their routes (`src/app/**`) are unchanged; only the layers beneath them moved.

```
src/
  app/                      expo-router screens (routes unchanged)
  components/               buttons, cards, inputs (incl. GooglePlacesAutocomplete), modals, texts, toasts
  contexts/                 Auth, Location, Socket, Theme, Toast providers
  config/
    env.ts                  BaseUrl, WEB_BASE_URL
    keys.ts                 API keys
  services/
    api/
      httpClient.ts         authed axios instance (token + auto-logout) and publicClient (no auth)
      endpoints.ts          every REST path in one place
      errors.ts             getErrorMessage / getErrorBody
      auth|user|rides|messages.api.ts   typed request functions
    socket/socketClient.ts  shared Socket.IO connection + event names
    storage/authStorage.ts  SecureStore / AsyncStorage token + user persistence
  store/
    index.ts                configureStore, RootState, AppDispatch
    rootReducer.ts          { auth, user, rides, messages }
    hooks.ts                useAppDispatch, useAppSelector
    slices/<domain>/
      <domain>.types.ts     state + payload types
      <domain>.thunks.ts    createAsyncThunk calls into services/api
      <domain>.slice.ts     reducers
      <domain>.selectors.ts memoised selectors
      index.ts              public barrel — import from "@/store/slices/<domain>"
  utils/route.tsx           map/route helpers and ride-phase UI constants
```

## State conventions

- Screens import thunks/selectors from the slice barrel and use `useAppDispatch` / `useAppSelector`.
- Thunks never call axios directly; they call `services/api/*`.
- Loading/error matchers are scoped to each slice's own thunks (`isPending(...sliceThunks)`),
  so one slice's request no longer flips another slice's status.
- Rides are normalised with `createEntityAdapter` (`ids`/`entities`) plus `allRideIds`,
  `ongoingRideIds` and `currentRideId`; read them through `selectCustomerRides`,
  `selectOngoingRides`, `selectCurrentRide`, `selectRideById`.
- Thunk action types, arguments, return payloads and rejection payloads are unchanged,
  so every existing `.unwrap()` / `.then(res => res.payload)` call behaves as before.
