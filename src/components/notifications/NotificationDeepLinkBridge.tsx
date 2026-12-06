/**
 * Routes notification taps (foreground, background, cold start) once the
 * customer is signed in and the router is mounted.
 */
import { useCallback } from "react";
import { router, useRootNavigationState } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { useNotificationDeepLinks, type DeepLinkIntent } from "@/services/notifications/deepLinks";
import { notificationState } from "@/services/notifications/notificationState";

export function NotificationDeepLinkBridge() {
  const { isLoading, isAuthenticated } = useAuth();
  const navReady = !!useRootNavigationState()?.key;

  const navigate = useCallback((intent: DeepLinkIntent) => {
    if (intent.kind === "chat") {
      const params = {
        rideId: intent.rideId,
        driverName: intent.senderName ?? "",
        imageUrl: intent.senderAvatar ?? "",
        phoneNumber: intent.senderPhone ?? "",
        highlight: intent.messageUuid ?? "",
      };
      if (notificationState.isChatOpen(intent.rideId)) {
        router.setParams({ highlight: params.highlight }); // already there: just highlight
      } else {
        router.push({ pathname: "/(book)/messages", params });
      }
    } else if (intent.kind === "missed_call") {
      router.push({ pathname: "/(book)/finding_rider", params: { ride_id: intent.rideId } });
    } else if (intent.kind === "support") {
      // admin=1 only opens the admin view; the server still checks support-admin access.
      router.push({ pathname: "/(sidebar)/support_ticket", params: { id: intent.ticketId, ...(intent.admin ? { admin: "1" } : {}) } });
    } else if (intent.kind === "wallet") {
      router.push("/(sidebar)/wallet");
    } else if (intent.kind === "ride") {
      // Live ride (accepted / started / payment) → the ride screen;
      // finished ride (completed / cancelled) → ride history.
      if (intent.status === "rideCompleted" || intent.status === "rideCancelled") {
        router.push("/(sidebar)/ride_history");
      } else {
        router.push({ pathname: "/(book)/finding_rider", params: { ride_id: intent.rideId } });
      }
    }
  }, []);

  useNotificationDeepLinks({ ready: !isLoading && isAuthenticated && navReady, navigate });
  return null;
}
