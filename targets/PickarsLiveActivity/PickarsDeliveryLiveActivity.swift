//  PickarsDeliveryLiveActivity.swift
//
//  The Lock Screen card and the three Dynamic Island presentations for a
//  Pickars delivery. One widget covers the whole journey — abandoned draft,
//  rider search, and the live delivery — because they are the same activity
//  moving through stages (see PickarsDeliveryStage).
//
//  Design
//  ------
//  • Dark: near-black card, white type, Pickars red (#FF0000) as the only accent.
//  • Lufga throughout (bundled in this extension, listed in its Info.plist
//    UIAppFonts). If a font ever fails to load, SwiftUI falls back to SF.
//  • No arrival times: the card shows what is certain — the stage, the rider
//    (plate, name, vehicle), the route, the tracking code and the price.

import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Look

private let pickarsRed = Color(red: 1, green: 0, blue: 0)
private let cardBlack = Color(red: 0.055, green: 0.055, blue: 0.065)
private let soft = Color.white.opacity(0.6)
private let faint = Color.white.opacity(0.12)

/// Fixed sizes: the Lock Screen card has a hard height limit (~160 pt), so its
/// text must not grow with the phone's text-size setting.
private enum Lufga {
  static func regular(_ size: CGFloat) -> Font { .custom("Lufga-Regular", fixedSize: size) }
  static func medium(_ size: CGFloat) -> Font { .custom("Lufga-Medium", fixedSize: size) }
  static func semibold(_ size: CGFloat) -> Font { .custom("Lufga-SemiBold", fixedSize: size) }
  static func bold(_ size: CGFloat) -> Font { .custom("Lufga-Bold", fixedSize: size) }
}

// MARK: - Widget

@available(iOS 16.1, *)
struct PickarsDeliveryLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PickarsDeliveryAttributes.self) { context in
      LockScreenCard(attributes: context.attributes, state: context.state)
        .activityBackgroundTint(cardBlack)
        .activitySystemActionForegroundColor(.white)
        .widgetURL(URL(string: context.attributes.deepLink))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          AppIcon(size: 34).padding(.leading, 4).padding(.top, 2)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let price = context.state.priceLabel {
            PricePill(price: price, paid: context.state.isPaid == true)
              .padding(.trailing, 4).padding(.top, 4)
          }
        }
        DynamicIslandExpandedRegion(.center) {
          IslandCenter(state: context.state)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 10) {
            RideTrack(stage: context.state.stage, draft: context.state.draftCompletion)
            RouteEnds(attributes: context.attributes)
          }
          .padding(.horizontal, 4)
          .padding(.top, 2)
        }
      } compactLeading: {
        PickarsMark(size: 20)
      } compactTrailing: {
        CompactStage(stage: context.state.stage)
      } minimal: {
        PickarsMark(size: 18)
      }
      .widgetURL(URL(string: context.attributes.deepLink))
      .keylineTint(pickarsRed)
    }
  }
}

// MARK: - Lock Screen card

@available(iOS 16.1, *)
struct LockScreenCard: View {
  let attributes: PickarsDeliveryAttributes
  let state: PickarsDeliveryState

  // iOS caps the Lock Screen card at ~160 pt, so: four short rows, tight padding.
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      // Icon + headline + plate (or tracking code)
      HStack(spacing: 10) {
        AppIcon(size: 26)
        Text(state.headline)
          .font(Lufga.bold(16))
          .foregroundStyle(.white)
          .lineLimit(1)
          .minimumScaleFactor(0.8)
        Spacer(minLength: 4)
        // The plate when there's a rider; otherwise (the Riders app) the tracking code.
        if let plate = state.riderPlate?.isEmpty == false ? state.riderPlate : attributes.trackingId {
          Text(plate.uppercased())
            .font(Lufga.bold(11))
            .tracking(0.9)
            .lineLimit(1)
            .fixedSize()
            .foregroundStyle(.white)
            .padding(.horizontal, 7)
            .padding(.vertical, 4)
            .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(faint))
            .overlay(RoundedRectangle(cornerRadius: 7, style: .continuous).stroke(Color.white.opacity(0.18), lineWidth: 1))
        }
      }

      // Rider (or detail) + price
      HStack(spacing: 8) {
        Text(riderLine ?? secondLine ?? "")
          .font(Lufga.medium(13))
          .foregroundStyle(.white.opacity(0.8))
          .lineLimit(1)
        Spacer(minLength: 6)
        if let price = state.priceLabel {
          PricePill(price: price, paid: state.isPaid == true)
        }
      }

      RideTrack(stage: state.stage, draft: state.draftCompletion)

      // Route on one line, under the two ends of the track
      HStack(spacing: 8) {
        Text(shortAddress(attributes.pickupAddress))
          .font(Lufga.medium(11))
          .foregroundStyle(soft)
          .lineLimit(1)
        Spacer(minLength: 8)
        Text(dropText)
          .font(Lufga.medium(11))
          .foregroundStyle(.white)
          .lineLimit(1)
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 13)
    // Never taller than iOS allows (160 pt); clip rather than be cut off unevenly.
    .frame(maxHeight: 158, alignment: .top)
    .dynamicTypeSize(.large)
  }

  private var dropText: String {
    let d = shortAddress(attributes.dropoffAddress)
    return attributes.stopCount > 1 && attributes.deliveryMode != "multi_pickup" ? "\(d) +\(attributes.stopCount - 1)" : d
  }

  /// The server's detail, unless it only repeats the rider line below it.
  private var secondLine: String? {
    let d = state.detail.trimmingCharacters(in: .whitespaces)
    if d.isEmpty { return state.stage == .draft ? "Tap to finish your booking" : nil }
    for repeatWord in [state.riderPlate, state.riderName, state.riderName?.components(separatedBy: " · ").last] {
      if let w = repeatWord, !w.isEmpty, d.localizedCaseInsensitiveContains(w) { return nil }
    }
    return d
  }

  private var riderLine: String? {
    let parts = [state.riderName, state.riderVehicle].compactMap { $0?.isEmpty == false ? $0 : nil }
    return parts.isEmpty ? nil : parts.joined(separator: " · ")
  }

}

// MARK: - Dynamic Island pieces

@available(iOS 16.1, *)
private struct IslandCenter: View {
  let state: PickarsDeliveryState
  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(state.headline)
        .font(Lufga.bold(15))
        .foregroundStyle(.white)
        .lineLimit(1)
      let rider = [state.riderPlate?.uppercased(), state.riderName].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " · ")
      Text(rider.isEmpty ? state.detail : rider)
        .font(Lufga.regular(12))
        .foregroundStyle(soft)
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

@available(iOS 16.1, *)
private struct CompactStage: View {
  let stage: PickarsDeliveryStage
  var body: some View {
    switch stage {
    case .searching, .searchTimedOut:
      ProgressView().progressViewStyle(.circular).tint(pickarsRed).scaleEffect(0.6)
    case .delivered:
      Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
    case .cancelled:
      Image(systemName: "xmark").font(.system(size: 12, weight: .bold)).foregroundStyle(soft)
    default:
      Image(systemName: stage.symbol).font(.system(size: 12, weight: .semibold)).foregroundStyle(pickarsRed)
    }
  }
}

// MARK: - Shared pieces

/// Progress line with the rider riding along it to the drop-off ring.
@available(iOS 16.1, *)
private struct RideTrack: View {
  let stage: PickarsDeliveryStage
  let draft: Double?

  var body: some View {
    let p: Double = stage == .draft ? Swift.max(0.05, Swift.min(1.0, draft ?? 0.05)) : stage.progress
    GeometryReader { geo in
      let end: CGFloat = 16
      let badgeW: CGFloat = 24
      let w: CGFloat = Swift.max(CGFloat(0), geo.size.width - end / CGFloat(2))
      let x: CGFloat = w * CGFloat(p)
      let maxX: CGFloat = geo.size.width - end - badgeW + CGFloat(2)
      let centred: CGFloat = x - badgeW / CGFloat(2)
      let badgeX: CGFloat = Swift.min(Swift.max(CGFloat(0), centred), maxX)
      ZStack(alignment: .leading) {
        Capsule().fill(faint).frame(width: w, height: 4)
        Capsule()
          .fill(stage == .cancelled ? soft : pickarsRed)
          .frame(width: max(4, x), height: 4)
        Circle()
          .strokeBorder(stage == .delivered ? Color.white : pickarsRed, lineWidth: 4)
          .background(Circle().fill(cardBlack))
          .frame(width: end, height: end)
          .offset(x: geo.size.width - end)
        RoundedRectangle(cornerRadius: 7, style: .continuous)
          .fill(Color.white)
          .frame(width: badgeW, height: 14)
          .overlay(RoundedRectangle(cornerRadius: 7, style: .continuous).stroke(cardBlack, lineWidth: 2.5))
          .offset(x: badgeX)
          .opacity(stage == .delivered || stage == .cancelled ? 0 : 1)
      }
      .frame(height: 18)
    }
    .frame(height: 18)
  }
}

/// Pickup on the left, drop-off on the right, under the track's two ends.
@available(iOS 16.1, *)
private struct RouteEnds: View {
  let attributes: PickarsDeliveryAttributes
  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      end("Pickup", shortAddress(attributes.pickupAddress), .leading)
      Spacer(minLength: 0)
      end(dropLabel, shortAddress(attributes.dropoffAddress), .trailing)
    }
  }

  private var dropLabel: String {
    attributes.stopCount > 1 && attributes.deliveryMode != "multi_pickup" ? "Drop-off · \(attributes.stopCount) stops" : "Drop-off"
  }

  private func end(_ label: String, _ value: String, _ align: HorizontalAlignment) -> some View {
    VStack(alignment: align, spacing: 1) {
      Text(label).font(Lufga.regular(10)).foregroundStyle(soft)
      Text(value).font(Lufga.medium(12)).foregroundStyle(.white).lineLimit(1)
    }
    .frame(maxWidth: 160, alignment: align == .leading ? .leading : .trailing)
  }
}

@available(iOS 16.1, *)
private struct PricePill: View {
  let price: String
  let paid: Bool
  var body: some View {
    HStack(spacing: 5) {
      Text(price).font(Lufga.bold(13))
      Text(paid ? "Paid" : "Due").font(Lufga.medium(10)).opacity(0.75)
    }
    .foregroundStyle(paid ? cardBlack : .white)
    .padding(.horizontal, 9)
    .padding(.vertical, 4)
    .background(Capsule().fill(paid ? Color.white : pickarsRed))
  }
}

/// "12 Olu Obasanjo Road, Port Harcourt, Rivers, Nigeria" → "12 Olu Obasanjo Road".
private func shortAddress(_ address: String) -> String {
  let first = address.split(separator: ",").first.map(String.init) ?? address
  let trimmed = first.trimmingCharacters(in: .whitespaces)
  return trimmed.isEmpty ? "Address pending" : trimmed
}

// MARK: - Brand (images live in this extension's Assets.xcassets)

@available(iOS 16.1, *)
private struct AppIcon: View {
  let size: CGFloat
  var body: some View {
    Image("PickarsIcon")
      .resizable()
      .interpolation(.high)
      .scaledToFit()
      .frame(width: size, height: size)
      .clipShape(RoundedRectangle(cornerRadius: size * 0.24, style: .continuous))
      .accessibilityLabel("Pickars")
  }
}

@available(iOS 16.1, *)
private struct PickarsMark: View {
  let size: CGFloat
  var body: some View {
    Image("PickarsMark")
      .resizable()
      .interpolation(.high)
      .scaledToFit()
      .frame(width: size, height: size)
      .accessibilityLabel("Pickars")
  }
}
