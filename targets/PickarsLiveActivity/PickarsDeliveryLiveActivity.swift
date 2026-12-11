//  PickarsDeliveryLiveActivity.swift
//
//  The Lock Screen card and the three Dynamic Island presentations for a
//  Pickars delivery. One widget covers the whole journey — abandoned draft,
//  rider search, and the live delivery — because they are the same activity
//  moving through stages (see PickarsDeliveryStage).
//
//  Design
//  ------
//  • Lufga throughout (bundled in this extension, listed in its Info.plist
//    UIAppFonts). If a font ever fails to load, SwiftUI falls back to SF.
//  • Black card, white type, Pickars red (#FF0000) as the only accent.
//  • Top: brand + tracking code. Middle: headline, detail and the arrival
//    time, big. Then a 4-step progress track, the route (pickup above
//    drop-off), and a footer with the rider and the price.
//  • `Text(date, style: .timer)` keeps the countdown moving with no push.

import ActivityKit
import SwiftUI
import WidgetKit

private let pickarsRed = Color(red: 1, green: 0, blue: 0)
private let ink = Color(red: 0.07, green: 0.07, blue: 0.08)
private let soft = Color.white.opacity(0.62)
private let faint = Color.white.opacity(0.14)

// MARK: - Lufga

private enum Lufga {
  static func regular(_ size: CGFloat) -> Font { .custom("Lufga-Regular", size: size) }
  static func medium(_ size: CGFloat) -> Font { .custom("Lufga-Medium", size: size) }
  static func semibold(_ size: CGFloat) -> Font { .custom("Lufga-SemiBold", size: size) }
  static func bold(_ size: CGFloat) -> Font { .custom("Lufga-Bold", size: size) }
}

@available(iOS 16.1, *)
struct PickarsDeliveryLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PickarsDeliveryAttributes.self) { context in
      LockScreenCard(attributes: context.attributes, state: context.state)
        .activityBackgroundTint(.white)
        .activitySystemActionForegroundColor(ink)
        .widgetURL(URL(string: context.attributes.deepLink))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          PickarsMark(size: 30)
            .padding(.leading, 4)
            .padding(.top, 2)
        }
        DynamicIslandExpandedRegion(.trailing) {
          ArrivalBlock(state: context.state, compact: true)
            .padding(.trailing, 4)
        }
        DynamicIslandExpandedRegion(.center) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.headline)
              .font(Lufga.bold(15))
              .foregroundStyle(.white)
              .lineLimit(1)
            if !context.state.detail.isEmpty {
              Text(context.state.detail)
                .font(Lufga.regular(12))
                .foregroundStyle(soft)
                .lineLimit(1)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 10) {
            StageTrack(stage: context.state.stage)
            HStack(spacing: 6) {
              Circle().fill(pickarsRed).frame(width: 6, height: 6)
              Text(shortAddress(context.attributes.dropoffAddress))
                .font(Lufga.medium(12))
                .foregroundStyle(.white.opacity(0.85))
                .lineLimit(1)
              Spacer(minLength: 6)
              if let price = context.state.priceLabel {
                PricePill(price: price, paid: context.state.isPaid == true)
              }
            }
          }
          .padding(.horizontal, 4)
          .padding(.top, 4)
        }
      } compactLeading: {
        PickarsMark(size: 20)
      } compactTrailing: {
        compactTrailing(context.state)
      } minimal: {
        PickarsMark(size: 18)
      }
      .widgetURL(URL(string: context.attributes.deepLink))
      .keylineTint(pickarsRed)
    }
  }
}

// MARK: - Lock Screen / Notification Centre

/// White card: big headline + logo, plate chip and vehicle, a track with the
/// rider moving along it to the drop-off, then the price.
@available(iOS 16.1, *)
private struct LockScreenCard: View {
  let attributes: PickarsDeliveryAttributes
  let state: PickarsDeliveryState

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .center, spacing: 10) {
        Text(title)
          .font(Lufga.bold(20))
          .foregroundStyle(ink)
          .lineLimit(1)
          .minimumScaleFactor(0.75)
        Spacer(minLength: 6)
        Image("PickarsIcon")
          .resizable()
          .interpolation(.high)
          .scaledToFit()
          .frame(width: 30, height: 30)
          .clipShape(RoundedRectangle(cornerRadius: 7.5, style: .continuous))
          .accessibilityLabel("Pickars")
      }

      HStack(spacing: 8) {
        if let plate = state.riderPlate, !plate.isEmpty {
          Text(plate.uppercased())
            .font(Lufga.bold(13))
            .tracking(1)
            .foregroundStyle(ink)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(Color.black.opacity(0.05)))
            .overlay(RoundedRectangle(cornerRadius: 7, style: .continuous).stroke(Color.black.opacity(0.12), lineWidth: 1))
        }
        Text(subtitle)
          .font(Lufga.regular(14))
          .foregroundStyle(ink.opacity(0.55))
          .lineLimit(1)
        Spacer(minLength: 6)
        if let price = state.priceLabel {
          HStack(spacing: 4) {
            Text(price).font(Lufga.bold(15)).foregroundStyle(ink)
            Text(state.isPaid == true ? "Paid" : "Due")
              .font(Lufga.medium(10))
              .foregroundStyle(state.isPaid == true ? .white : ink.opacity(0.6))
              .padding(.horizontal, 6)
              .padding(.vertical, 2)
              .background(Capsule().fill(state.isPaid == true ? pickarsRed : Color.black.opacity(0.06)))
          }
        }
      }

      RideTrack(stage: state.stage, draft: state.draftCompletion)
        .padding(.top, 2)
    }
    .padding(.horizontal, 20)
    .padding(.vertical, 18)
  }

  /// "Arriving in 4 minutes" when we know, else the stage headline.
  private var title: String {
    if !state.stage.isTerminal, let m = minutesLeft {
      return m <= 1 ? "Arriving now" : "Arriving in \(m) minutes"
    }
    return state.headline
  }

  private var minutesLeft: Int? {
    if let at = state.etaAt, at > Date() { return max(1, Int((at.timeIntervalSinceNow / 60).rounded())) }
    return state.etaMinutes
  }

  private var subtitle: String {
    let ride = [state.riderName, state.riderVehicle].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: " · ")
    if !ride.isEmpty { return ride }
    if !state.detail.isEmpty { return state.detail }
    return "To " + shortAddress(attributes.dropoffAddress)
  }
}

/// Progress line with the rider riding along it and the drop-off at the end.
@available(iOS 16.1, *)
private struct RideTrack: View {
  let stage: PickarsDeliveryStage
  let draft: Double?

  var body: some View {
    let p = stage == .draft ? max(0.05, min(1, draft ?? 0.05)) : stage.progress
    GeometryReader { geo in
      let end: CGFloat = 22
      let w = max(0, geo.size.width - end - 6)
      let x = w * p
      ZStack(alignment: .leading) {
        Capsule().fill(Color.black.opacity(0.08)).frame(width: w, height: 6)
        Capsule().fill(stage == .cancelled ? Color.gray : pickarsRed).frame(width: max(6, x), height: 6)
        // Drop-off
        Circle()
          .strokeBorder(pickarsRed, lineWidth: 5)
          .background(Circle().fill(.white))
          .frame(width: end, height: end)
          .offset(x: geo.size.width - end)
        // Rider
        Image(systemName: stage == .delivered ? "checkmark" : stage == .cancelled ? "xmark" : "scooter")
          .font(.system(size: 14, weight: .bold))
          .foregroundStyle(.white)
          .frame(width: 32, height: 32)
          .background(Circle().fill(stage == .cancelled ? Color.gray : ink))
          .overlay(Circle().stroke(.white, lineWidth: 3))
          .shadow(color: .black.opacity(0.18), radius: 3, y: 1)
          .offset(x: min(max(0, x - 16), geo.size.width - end - 32))
      }
      .frame(height: 32)
    }
    .frame(height: 32)
  }
}

// MARK: - Pieces


/// Four steps: rider found → at pickup → on the way → delivered.
@available(iOS 16.1, *)
private struct StageTrack: View {
  let stage: PickarsDeliveryStage

  private var step: Int {
    switch stage {
    case .draft, .searching, .searchTimedOut: return 0
    case .assigned: return 1
    case .atPickup: return 2
    case .inTransit, .arriving: return 3
    case .delivered, .cancelled: return 4
    }
  }

  var body: some View {
    HStack(spacing: 5) {
      ForEach(0..<4, id: \.self) { i in
        Capsule()
          .fill(fill(i))
          .frame(height: 5)
      }
    }
  }

  private func fill(_ i: Int) -> Color {
    if stage == .cancelled { return Color.white.opacity(0.25) }
    if i < step { return pickarsRed }
    if i == step && !stage.isTerminal { return pickarsRed.opacity(0.4) }
    return faint
  }
}


/// Arrival time, big: a live countdown when an absolute time is known (keeps
/// ticking with no push), otherwise minutes, the search timer, or a tick.
@available(iOS 16.1, *)
private struct ArrivalBlock: View {
  let state: PickarsDeliveryState
  let compact: Bool

  var body: some View {
    let big = compact ? 20.0 : 26.0
    VStack(alignment: .trailing, spacing: 1) {
      if let etaAt = state.etaAt, !state.stage.isTerminal, etaAt > Date() {
        Text(etaAt, style: .timer)
          .font(Lufga.bold(big))
          .monospacedDigit()
          .multilineTextAlignment(.trailing)
          .foregroundStyle(.white)
          .frame(maxWidth: compact ? 70 : 90, alignment: .trailing)
        caption("arrives in")
      } else if let minutes = state.etaMinutes, !state.stage.isTerminal {
        HStack(alignment: .firstTextBaseline, spacing: 2) {
          Text("\(minutes)").font(Lufga.bold(big)).foregroundStyle(.white)
          Text("min").font(Lufga.medium(compact ? 11 : 13)).foregroundStyle(soft)
        }
        caption("away")
      } else if state.stage == .searching {
        if let seconds = state.searchSeconds {
          Text("\(seconds)s").font(Lufga.bold(compact ? 17 : 20)).monospacedDigit().foregroundStyle(.white)
        }
        caption(state.ridersNearby.map { "\($0) riders nearby" } ?? "finding rider")
      } else if state.stage == .delivered {
        Image(systemName: "checkmark.circle.fill")
          .font(.system(size: compact ? 22 : 28))
          .foregroundStyle(.white)
      } else if state.stage == .cancelled {
        Image(systemName: "xmark.circle.fill")
          .font(.system(size: compact ? 22 : 28))
          .foregroundStyle(.white.opacity(0.5))
      }
    }
  }

  private func caption(_ text: String) -> some View {
    Text(text).font(Lufga.regular(10)).foregroundStyle(soft).lineLimit(1)
  }
}

@available(iOS 16.1, *)
private struct PricePill: View {
  let price: String
  let paid: Bool
  var body: some View {
    HStack(spacing: 4) {
      Text(price).font(Lufga.bold(13))
      Text(paid ? "Paid" : "Due").font(Lufga.medium(10)).opacity(0.7)
    }
    .foregroundStyle(paid ? Color.black : .white)
    .padding(.horizontal, 10)
    .padding(.vertical, 5)
    .background(Capsule().fill(paid ? Color.white : faint))
  }
}

@available(iOS 16.1, *)
@ViewBuilder
private func compactTrailing(_ state: PickarsDeliveryState) -> some View {
  if let etaAt = state.etaAt, !state.stage.isTerminal, etaAt > Date() {
    Text(etaAt, style: .timer)
      .font(Lufga.semibold(13))
      .monospacedDigit()
      .foregroundStyle(.white)
      .frame(maxWidth: 52)
  } else if let minutes = state.etaMinutes, !state.stage.isTerminal {
    Text("\(minutes)m").font(Lufga.semibold(13)).foregroundStyle(.white)
  } else if state.stage == .searching {
    ProgressView().progressViewStyle(.circular).tint(pickarsRed).scaleEffect(0.6)
  } else if state.stage == .delivered {
    Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
  } else {
    Circle().fill(pickarsRed).frame(width: 7, height: 7)
  }
}

/// "12 Olu Obasanjo Road, Port Harcourt, Rivers, Nigeria" → "12 Olu Obasanjo Road".
private func shortAddress(_ address: String) -> String {
  let first = address.split(separator: ",").first.map(String.init) ?? address
  let trimmed = first.trimmingCharacters(in: .whitespaces)
  return trimmed.isEmpty ? "Address pending" : trimmed
}

// MARK: - Brand

/// The Pickars "P" mark. Image lives in this extension's Assets.xcassets.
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
