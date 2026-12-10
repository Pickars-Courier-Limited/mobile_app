//  PickarsDeliveryAttributes.swift
//
//  THE shared contract between three places:
//    1. the app target            (modules/pickars-live-activity → ActivityKit calls)
//    2. the widget extension      (targets/PickarsLiveActivity → Lock Screen / Dynamic Island)
//    3. the server's APNs payload (server/src/services/notification/liveActivity.service.js)
//
//  This one file is compiled into BOTH iOS targets (the config plugin adds it
//  to the widget target's sources), so the attributes and the content state can
//  never drift apart between the app and its widget.
//
//  Keys here must match, byte for byte, the JSON the server sends in
//  `aps.content-state`, and the TypeScript types in
//  src/services/liveActivity/types.ts. CodingKeys are declared explicitly for
//  exactly that reason: Swift property names are free to change, the wire
//  format is not.

import Foundation

#if canImport(ActivityKit)
  import ActivityKit
#endif

/// Where a delivery is in its life. One flat list covering the local-only
/// draft stages and the server-driven delivery stages, because a single Live
/// Activity walks the whole way: draft → searching → … → delivered.
public enum PickarsDeliveryStage: String, Codable, Hashable, CaseIterable, Sendable {
  /// The customer filled part of "Send a package" and left the app.
  case draft
  /// Request submitted; the server is looking for a rider.
  case searching
  /// Nobody accepted inside the search window (local fallback).
  case searchTimedOut = "search_timed_out"
  /// A rider accepted and is heading to the pickup.
  case assigned
  /// Rider is close to / at the pickup.
  case atPickup = "at_pickup"
  /// Parcel collected, moving to the drop-off.
  case inTransit = "in_transit"
  /// Nearly at the drop-off.
  case arriving
  case delivered
  case cancelled

  /// 0…1, how far along the ring/bar should be drawn. Kept in Swift (not sent
  /// over the wire) so an old build never renders a progress value it doesn't
  /// understand.
  public var progress: Double {
    switch self {
    case .draft: return 0.05
    case .searching, .searchTimedOut: return 0.15
    case .assigned: return 0.4
    case .atPickup: return 0.55
    case .inTransit: return 0.75
    case .arriving: return 0.9
    case .delivered, .cancelled: return 1.0
    }
  }

  public var isTerminal: Bool { self == .delivered || self == .cancelled }

  /// SF Symbol shown in the Dynamic Island's compact leading slot.
  public var symbol: String {
    switch self {
    case .draft: return "square.and.pencil"
    case .searching, .searchTimedOut: return "dot.radiowaves.left.and.right"
    case .assigned, .atPickup: return "figure.outdoor.cycle"
    case .inTransit, .arriving: return "shippingbox.fill"
    case .delivered: return "checkmark.circle.fill"
    case .cancelled: return "xmark.circle.fill"
    }
  }
}

/// What kind of activity this is. Two kinds share one widget so the draft can
/// become a real delivery without the user seeing the card disappear and a new
/// one appear.
public enum PickarsActivityKind: String, Codable, Hashable, Sendable {
  /// Started locally when the booking flow is abandoned.
  case draft
  /// Started when the delivery request is submitted.
  case delivery
}

#if canImport(ActivityKit)

  @available(iOS 16.1, *)
  public struct PickarsDeliveryAttributes: ActivityAttributes, Sendable {
    public typealias ContentState = PickarsDeliveryState

    /// draft | delivery — fixed for the life of the activity.
    public let kind: PickarsActivityKind
    /// Draft id (local uuid) or the ride's Mongo `_id`. The server addresses
    /// push updates by this value.
    public let orderRef: String
    /// Human tracking code (e.g. "ADA-7K2M9Q"), once the ride exists.
    public let trackingId: String?
    public let pickupAddress: String
    public let dropoffAddress: String
    /// Drop-offs (multi_dropoff) or pickups (multi_pickup) in this order.
    public let stopCount: Int
    /// "multi_dropoff" | "multi_pickup".
    public let deliveryMode: String
    /// pickars:// URL the whole card opens — the resume screen for a draft,
    /// the live ride screen for a delivery.
    public let deepLink: String
    public let startedAt: Date

    public init(
      kind: PickarsActivityKind,
      orderRef: String,
      trackingId: String? = nil,
      pickupAddress: String,
      dropoffAddress: String,
      stopCount: Int,
      deliveryMode: String,
      deepLink: String,
      startedAt: Date
    ) {
      self.kind = kind
      self.orderRef = orderRef
      self.trackingId = trackingId
      self.pickupAddress = pickupAddress
      self.dropoffAddress = dropoffAddress
      self.stopCount = stopCount
      self.deliveryMode = deliveryMode
      self.deepLink = deepLink
      self.startedAt = startedAt
    }

    enum CodingKeys: String, CodingKey {
      case kind, orderRef, trackingId, pickupAddress, dropoffAddress
      case stopCount, deliveryMode, deepLink, startedAt
    }
  }

  /// The part that changes. Everything is optional except the stage and the
  /// two lines of copy, so a server push that knows less than the app (or an
  /// app build older than the server) still renders a correct card.
  @available(iOS 16.1, *)
  public struct PickarsDeliveryState: Codable, Hashable, Sendable {
    public let stage: PickarsDeliveryStage
    /// Bold first line, e.g. "Rider on the way".
    public let headline: String
    /// Second line, e.g. "Chinedu · AKW-221-QR".
    public let detail: String

    public let riderName: String?
    public let riderVehicle: String?
    public let riderPlate: String?

    /// Minutes to the next milestone, when the server knows one.
    public let etaMinutes: Int?
    /// Absolute arrival time; preferred over `etaMinutes` because iOS can keep
    /// a timer live on the Lock Screen without any push.
    public let etaAt: Date?

    /// e.g. "₦6,500" — already formatted, so the widget never does currency.
    public let priceLabel: String?
    public let isPaid: Bool?

    /// Draft / searching extras.
    public let searchSeconds: Int?
    public let ridersNearby: Int?
    /// 0…1 of the booking form that is filled in (draft only).
    public let draftCompletion: Double?

    public let updatedAt: Date

    public init(
      stage: PickarsDeliveryStage,
      headline: String,
      detail: String,
      riderName: String? = nil,
      riderVehicle: String? = nil,
      riderPlate: String? = nil,
      etaMinutes: Int? = nil,
      etaAt: Date? = nil,
      priceLabel: String? = nil,
      isPaid: Bool? = nil,
      searchSeconds: Int? = nil,
      ridersNearby: Int? = nil,
      draftCompletion: Double? = nil,
      updatedAt: Date = Date()
    ) {
      self.stage = stage
      self.headline = headline
      self.detail = detail
      self.riderName = riderName
      self.riderVehicle = riderVehicle
      self.riderPlate = riderPlate
      self.etaMinutes = etaMinutes
      self.etaAt = etaAt
      self.priceLabel = priceLabel
      self.isPaid = isPaid
      self.searchSeconds = searchSeconds
      self.ridersNearby = ridersNearby
      self.draftCompletion = draftCompletion
      self.updatedAt = updatedAt
    }

    enum CodingKeys: String, CodingKey {
      case stage, headline, detail
      case riderName, riderVehicle, riderPlate
      case etaMinutes, etaAt, priceLabel, isPaid
      case searchSeconds, ridersNearby, draftCompletion, updatedAt
    }

    /// Dates arrive from the server as epoch seconds (`etaAt: 1765371600`) and
    /// from the app as JS milliseconds. Both are accepted; anything else is
    /// treated as absent rather than failing the whole decode, because a
    /// failed decode means no Live Activity at all.
    public init(from decoder: Decoder) throws {
      let c = try decoder.container(keyedBy: CodingKeys.self)
      stage = (try? c.decode(PickarsDeliveryStage.self, forKey: .stage)) ?? .searching
      headline = (try? c.decode(String.self, forKey: .headline)) ?? "Pickars delivery"
      detail = (try? c.decode(String.self, forKey: .detail)) ?? ""
      riderName = try? c.decodeIfPresent(String.self, forKey: .riderName)
      riderVehicle = try? c.decodeIfPresent(String.self, forKey: .riderVehicle)
      riderPlate = try? c.decodeIfPresent(String.self, forKey: .riderPlate)
      etaMinutes = try? c.decodeIfPresent(Int.self, forKey: .etaMinutes)
      etaAt = Self.date(from: try? c.decodeIfPresent(Double.self, forKey: .etaAt))
      priceLabel = try? c.decodeIfPresent(String.self, forKey: .priceLabel)
      isPaid = try? c.decodeIfPresent(Bool.self, forKey: .isPaid)
      searchSeconds = try? c.decodeIfPresent(Int.self, forKey: .searchSeconds)
      ridersNearby = try? c.decodeIfPresent(Int.self, forKey: .ridersNearby)
      draftCompletion = try? c.decodeIfPresent(Double.self, forKey: .draftCompletion)
      updatedAt = Self.date(from: try? c.decodeIfPresent(Double.self, forKey: .updatedAt)) ?? Date()
    }

    public func encode(to encoder: Encoder) throws {
      var c = encoder.container(keyedBy: CodingKeys.self)
      try c.encode(stage, forKey: .stage)
      try c.encode(headline, forKey: .headline)
      try c.encode(detail, forKey: .detail)
      try c.encodeIfPresent(riderName, forKey: .riderName)
      try c.encodeIfPresent(riderVehicle, forKey: .riderVehicle)
      try c.encodeIfPresent(riderPlate, forKey: .riderPlate)
      try c.encodeIfPresent(etaMinutes, forKey: .etaMinutes)
      try c.encodeIfPresent(etaAt.map { $0.timeIntervalSince1970 }, forKey: .etaAt)
      try c.encodeIfPresent(priceLabel, forKey: .priceLabel)
      try c.encodeIfPresent(isPaid, forKey: .isPaid)
      try c.encodeIfPresent(searchSeconds, forKey: .searchSeconds)
      try c.encodeIfPresent(ridersNearby, forKey: .ridersNearby)
      try c.encodeIfPresent(draftCompletion, forKey: .draftCompletion)
      try c.encode(updatedAt.timeIntervalSince1970, forKey: .updatedAt)
    }

    /// Epoch seconds or JS milliseconds → Date. Values past ~year 2300 are
    /// read as milliseconds.
    private static func date(from value: Double?) -> Date? {
      guard let value, value > 0 else { return nil }
      return Date(timeIntervalSince1970: value > 10_000_000_000 ? value / 1000 : value)
    }
  }

#endif
