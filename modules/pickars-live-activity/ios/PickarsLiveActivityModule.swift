//  PickarsLiveActivityModule.swift
//
//  The JS → ActivityKit bridge. Everything it exposes is safe to call on any
//  device: on iOS < 16.1, on a simulator, or when the user has turned Live
//  Activities off, the functions resolve with `false` / `null` instead of
//  throwing, so the JS layer never needs a version check of its own.
//
//  Tokens
//  ------
//  Two different APNs tokens matter here, and they are NOT interchangeable:
//    • update token    — per activity, from `activity.pushTokenUpdates`.
//                        Lets the server update/end THAT activity.
//    • start token     — per app, iOS 17.2+, from
//                        `Activity.pushToStartTokenUpdates`. Lets the server
//                        start an activity when none is running (e.g. the
//                        rider accepts while the app is killed).
//  Both are emitted to JS as events; JS uploads them to the server.

import ExpoModulesCore
import Foundation

#if canImport(ActivityKit)
  import ActivityKit
#endif

private let kEventUpdateToken = "onPushTokenChange"
private let kEventStartToken = "onPushToStartTokenChange"
private let kEventStateChange = "onActivityStateChange"

public class PickarsLiveActivityModule: Module {
  /// Live activities this process started, by `orderRef`.
  private var tokenTasks: [String: Task<Void, Never>] = [:]
  private var stateTasks: [String: Task<Void, Never>] = [:]
  private var startTokenTask: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("PickarsLiveActivity")

    Events(kEventUpdateToken, kEventStartToken, kEventStateChange)

    /// true only when this OS supports Live Activities AND the user has left
    /// them enabled for Pickars in Settings → Pickars → Live Activities.
    Function("isSupported") { () -> Bool in
      #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
          return ActivityAuthorizationInfo().areActivitiesEnabled
        }
      #endif
      return false
    }

    /// Whether the server may start an activity by push (iOS 17.2+).
    Function("supportsPushToStart") { () -> Bool in
      #if canImport(ActivityKit)
        if #available(iOS 17.2, *) { return true }
      #endif
      return false
    }

    /// `orderRef`s of the activities currently on screen, so JS can reconcile
    /// after a cold start (the app may be killed while an activity lives on).
    Function("getRunningActivities") { () -> [[String: Any]] in
      #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
          return Activity<PickarsDeliveryAttributes>.activities.map { activity in
            [
              "orderRef": activity.attributes.orderRef,
              "kind": activity.attributes.kind.rawValue,
              "stage": activity.content.state.stage.rawValue,
              "activityId": activity.id,
            ]
          }
        }
      #endif
      return []
    }

    /// Starts an activity, or — when one already runs for this `orderRef` —
    /// updates it in place. That in-place path is what makes "draft becomes a
    /// real delivery" one continuous card instead of two.
    ///
    /// - Returns the activity id, or nil when the start was refused.
    AsyncFunction("start") { (attributes: [String: Any], state: [String: Any], staleAfterSeconds: Double?) -> String? in
      #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
          guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            NSLog("[LiveActivity] start refused: activities disabled for this app")
            return nil
          }
          guard let attrs = Self.decodeAttributes(attributes) else {
            NSLog("[LiveActivity] start refused: bad attributes")
            return nil
          }
          guard let content = Self.decodeState(state) else {
            NSLog("[LiveActivity] start refused: bad content state")
            return nil
          }

          // Already running for this order → update, don't stack a second card.
          if let existing = Activity<PickarsDeliveryAttributes>.activities
            .first(where: { $0.attributes.orderRef == attrs.orderRef })
          {
            await existing.update(Self.content(content, staleAfterSeconds))
            self.observe(existing)
            return existing.id
          }

          do {
            let activity = try Activity.request(
              attributes: attrs,
              content: Self.content(content, staleAfterSeconds),
              pushType: .token
            )
            NSLog("[LiveActivity] started \(activity.id) for \(attrs.orderRef) stage=\(content.stage.rawValue)")
            self.observe(activity)
            return activity.id
          } catch {
            NSLog("[LiveActivity] start failed: \(error.localizedDescription)")
            return nil
          }
        }
      #endif
      return nil
    }

    /// Updates the activity for `orderRef`. `alert` (title/body) makes iOS
    /// show a heads-up banner for the change — used sparingly: rider accepted,
    /// parcel picked up, delivered.
    AsyncFunction("update") { (orderRef: String, state: [String: Any], staleAfterSeconds: Double?, alert: [String: String]?) -> Bool in
      #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
          guard
            let activity = Activity<PickarsDeliveryAttributes>.activities
              .first(where: { $0.attributes.orderRef == orderRef }),
            let content = Self.decodeState(state)
          else { return false }

          var alertConfig: AlertConfiguration?
          if let alert, let title = alert["title"], let body = alert["body"] {
            alertConfig = AlertConfiguration(
              title: LocalizedStringResource(stringLiteral: title),
              body: LocalizedStringResource(stringLiteral: body),
              sound: .default
            )
          }
          await activity.update(Self.content(content, staleAfterSeconds), alertConfiguration: alertConfig)
          return true
        }
      #endif
      return false
    }

    /// Ends the activity for `orderRef`. `dismissAfterSeconds`: nil → leave the
    /// final card on the Lock Screen for the system's default window, 0 →
    /// remove it at once.
    AsyncFunction("end") { (orderRef: String, state: [String: Any]?, dismissAfterSeconds: Double?) -> Bool in
      #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
          let matches = Activity<PickarsDeliveryAttributes>.activities
            .filter { $0.attributes.orderRef == orderRef }
          guard !matches.isEmpty else { return false }

          let policy: ActivityUIDismissalPolicy = {
            guard let dismissAfterSeconds else { return .default }
            if dismissAfterSeconds <= 0 { return .immediate }
            return .after(Date().addingTimeInterval(dismissAfterSeconds))
          }()

          for activity in matches {
            let final = state.flatMap { Self.decodeState($0) }
            await activity.end(final.map { Self.content($0, nil) }, dismissalPolicy: policy)
            self.stopObserving(activity.attributes.orderRef)
            NSLog("[LiveActivity] ended \(activity.id) for \(orderRef)")
          }
          return true
        }
      #endif
      return false
    }

    /// Ends every Pickars activity — used on sign-out, so the next person to
    /// hold the phone never sees the previous account's delivery.
    AsyncFunction("endAll") { () -> Int in
      #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
          let all = Activity<PickarsDeliveryAttributes>.activities
          for activity in all {
            await activity.end(nil, dismissalPolicy: .immediate)
            self.stopObserving(activity.attributes.orderRef)
          }
          return all.count
        }
      #endif
      return 0
    }

    /// Starts watching the app-wide push-to-start token (iOS 17.2+). Safe to
    /// call repeatedly; only the first call subscribes.
    Function("observePushToStartToken") { () -> Bool in
      #if canImport(ActivityKit)
        if #available(iOS 17.2, *) {
          guard self.startTokenTask == nil else { return true }
          self.startTokenTask = Task { [weak self] in
            for await tokenData in Activity<PickarsDeliveryAttributes>.pushToStartTokenUpdates {
              let token = tokenData.map { String(format: "%02x", $0) }.joined()
              NSLog("[LiveActivity] push-to-start token \(token.prefix(10))…")
              self?.sendEvent(kEventStartToken, ["token": token])
            }
          }
          return true
        }
      #endif
      return false
    }

    OnDestroy {
      self.tokenTasks.values.forEach { $0.cancel() }
      self.stateTasks.values.forEach { $0.cancel() }
      self.startTokenTask?.cancel()
    }
  }

  // MARK: - Observation

  #if canImport(ActivityKit)
    /// Streams this activity's update token and its lifecycle state to JS. The
    /// token is what the server needs to push content updates, so it must be
    /// uploaded every time iOS rotates it — not only at start.
    @available(iOS 16.2, *)
    private func observe(_ activity: Activity<PickarsDeliveryAttributes>) {
      let ref = activity.attributes.orderRef
      tokenTasks[ref]?.cancel()
      stateTasks[ref]?.cancel()

      tokenTasks[ref] = Task { [weak self] in
        for await tokenData in activity.pushTokenUpdates {
          let token = tokenData.map { String(format: "%02x", $0) }.joined()
          NSLog("[LiveActivity] update token for \(ref): \(token.prefix(10))…")
          self?.sendEvent(
            kEventUpdateToken,
            [
              "orderRef": ref,
              "kind": activity.attributes.kind.rawValue,
              "activityId": activity.id,
              "token": token,
            ])
        }
      }

      stateTasks[ref] = Task { [weak self] in
        for await state in activity.activityStateUpdates {
          let name: String
          switch state {
          case .active: name = "active"
          case .ended: name = "ended"
          case .dismissed: name = "dismissed"
          case .stale: name = "stale"
          @unknown default: name = "unknown"
          }
          NSLog("[LiveActivity] \(ref) → \(name)")
          self?.sendEvent(kEventStateChange, ["orderRef": ref, "state": name])
          if state == .dismissed || state == .ended { self?.stopObserving(ref) }
        }
      }
    }
  #endif

  private func stopObserving(_ orderRef: String) {
    tokenTasks.removeValue(forKey: orderRef)?.cancel()
    stateTasks.removeValue(forKey: orderRef)?.cancel()
  }

  // MARK: - JS dictionary → Swift

  #if canImport(ActivityKit)
    /// JS objects come in as `[String: Any]`; round-tripping them through JSON
    /// means the decoding rules live in ONE place (the Codable conformances in
    /// PickarsDeliveryAttributes.swift), shared with the server's push payload.
    private static func decode<T: Decodable>(_ dict: [String: Any], as type: T.Type) -> T? {
      guard JSONSerialization.isValidJSONObject(dict),
        let data = try? JSONSerialization.data(withJSONObject: dict)
      else { return nil }
      return try? JSONDecoder().decode(type, from: data)
    }

    @available(iOS 16.1, *)
    private static func decodeAttributes(_ dict: [String: Any]) -> PickarsDeliveryAttributes? {
      guard
        let kindRaw = dict["kind"] as? String,
        let kind = PickarsActivityKind(rawValue: kindRaw),
        let orderRef = dict["orderRef"] as? String, !orderRef.isEmpty
      else { return nil }
      let startedAtMs = dict["startedAt"] as? Double
      return PickarsDeliveryAttributes(
        kind: kind,
        orderRef: orderRef,
        trackingId: dict["trackingId"] as? String,
        pickupAddress: dict["pickupAddress"] as? String ?? "",
        dropoffAddress: dict["dropoffAddress"] as? String ?? "",
        stopCount: dict["stopCount"] as? Int ?? 1,
        deliveryMode: dict["deliveryMode"] as? String ?? "multi_dropoff",
        deepLink: dict["deepLink"] as? String ?? "pickars://",
        startedAt: startedAtMs.map { Date(timeIntervalSince1970: $0 / 1000) } ?? Date()
      )
    }

    @available(iOS 16.1, *)
    private static func decodeState(_ dict: [String: Any]) -> PickarsDeliveryState? {
      decode(dict, as: PickarsDeliveryState.self)
    }

    /// Wraps a state in an `ActivityContent`, adding the staleDate that makes
    /// iOS grey the card out when we've gone quiet (an abandoned draft, a lost
    /// connection) instead of showing stale information as if it were live.
    @available(iOS 16.2, *)
    private static func content(_ state: PickarsDeliveryState, _ staleAfterSeconds: Double?)
      -> ActivityContent<PickarsDeliveryState>
    {
      ActivityContent(
        state: state,
        staleDate: staleAfterSeconds.map { Date().addingTimeInterval($0) },
        relevanceScore: state.stage.isTerminal ? 0 : 100 - state.stage.progress * 10
      )
    }
  #endif
}
