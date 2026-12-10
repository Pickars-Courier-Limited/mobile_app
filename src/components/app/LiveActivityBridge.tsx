/**
 * Mounts the Live Activity plumbing once, next to the other app-wide bridges
 * in src/app/_layout.tsx.
 *
 * It owns the three things that can't live in a screen:
 *   0. loading the user's "Live delivery updates" switch, before anything can
 *      raise a card (its sync reader defaults to on until this resolves)
 *   1. APNs token listeners (update + push-to-start) → uploaded to the server
 *   2. the abandoned-draft trigger: app → background with an unfinished
 *      booking raises the reminder card; app → foreground takes it down
 *   3. cold-start reconciliation: cards survive the app being killed, so on
 *      launch we fetch the ongoing rides and end any card that no longer has
 *      a live delivery behind it
 *
 * Renders nothing.
 */
import { useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { getRidesOngoingForCustomer, selectOngoingRides } from "@/store/slices/rides";
import {
  attachTokenListeners,
  endEverything,
  isSupported,
  loadLiveActivityPreference,
  onAppBackgrounded,
  onAppForegrounded,
  reconcile,
} from "@/services/liveActivity";

export function LiveActivityBridge() {
  const { isAuthenticated, isLoading } = useAuth();
  const dispatch = useAppDispatch();
  const ongoing = useAppSelector(selectOngoingRides);
  const reconciled = useRef(false);
  const wasAuthenticated = useRef(false);
  const [prefLoaded, setPrefLoaded] = useState(false);

  // 0. The user's switch, read from the device before any card can be raised.
  useEffect(() => {
    loadLiveActivityPreference()
      .catch(() => undefined)
      .finally(() => setPrefLoaded(true));
  }, []);

  // 1. Token plumbing — once, as soon as we know Live Activities are available.
  //    This also registers the teardown the switch uses when turned off, so it
  //    must run even when the switch is currently off.
  useEffect(() => {
    if (!isSupported()) return;
    attachTokenListeners();
  }, []);

  // 2. Draft reminder follows the app's own foreground/background changes.
  useEffect(() => {
    if (!isSupported()) return;
    const onChange = (state: AppStateStatus) => {
      if (state === "active") {
        onAppForegrounded().catch(() => undefined);
      } else if (state === "background") {
        onAppBackgrounded().catch(() => undefined);
      }
    };
    const sub = AppState.addEventListener("change", onChange);
    return () => sub.remove();
  }, []);

  // 3. Cold start: ask the server what's actually ongoing, then make the cards
  //    on screen agree with it.
  useEffect(() => {
    if (!isSupported() || !prefLoaded || isLoading || !isAuthenticated || reconciled.current) return;
    reconciled.current = true;
    dispatch(getRidesOngoingForCustomer() as any)
      .unwrap?.()
      .then((res: any) => reconcile(res?.rides ?? []))
      .catch(() => reconcile([]));
  }, [dispatch, isAuthenticated, isLoading, prefLoaded]);

  // Keep the cards in step as the ongoing list changes (another device
  // cancelled, a ride finished while we were away).
  useEffect(() => {
    if (!isSupported() || !isAuthenticated || !reconciled.current) return;
    reconcile(ongoing as any[]).catch(() => undefined);
  }, [isAuthenticated, ongoing]);

  // Sign-out clears every card: the next person holding the phone must not see
  // the previous account's delivery.
  useEffect(() => {
    if (isLoading) return;
    if (wasAuthenticated.current && !isAuthenticated) {
      endEverything().catch(() => undefined);
      reconciled.current = false;
    }
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated, isLoading]);

  return null;
}
