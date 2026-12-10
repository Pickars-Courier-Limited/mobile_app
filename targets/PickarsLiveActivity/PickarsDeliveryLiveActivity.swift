//  PickarsDeliveryLiveActivity.swift
//
//  The Lock Screen card and the three Dynamic Island presentations for a
//  Pickars delivery. One widget covers the whole journey — abandoned draft,
//  rider search, and the live delivery — because they are the same activity
//  moving through stages (see PickarsDeliveryStage).
//
//  Design notes
//  ------------
//  • Pickars red (#FF0000) is the only accent; everything else is system
//    foreground colours so the card reads in light and dark.
//  • Addresses are long. They are truncated to one line each; the card shows
//    pickup → drop-off, never a wall of text.
//  • Where an absolute arrival time is known, `Text(date, style: .timer)` /
//    `.relative` is used so the countdown keeps moving WITHOUT any push.
//    That is the cheapest possible update and the reason etaAt exists.

import ActivityKit
import SwiftUI
import WidgetKit

private let pickarsRed = Color(red: 1, green: 0, blue: 0)

@available(iOS 16.1, *)
struct PickarsDeliveryLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PickarsDeliveryAttributes.self) { context in
      LockScreenCard(attributes: context.attributes, state: context.state)
        .activityBackgroundTint(Color.black.opacity(0.92))
        .activitySystemActionForegroundColor(.white)
        .widgetURL(URL(string: context.attributes.deepLink))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          PickarsAppIcon(stage: context.state.stage, size: 36)
            .padding(.leading, 2)
        }
        DynamicIslandExpandedRegion(.trailing) {
          etaBadge(context.state)
        }
        DynamicIslandExpandedRegion(.center) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.headline)
              .font(.caption).bold()
              .lineLimit(1)
            if !context.state.detail.isEmpty {
              Text(context.state.detail)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
            }
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 6) {
            StageBar(stage: context.state.stage)
            HStack(spacing: 4) {
              Text(shortAddress(context.attributes.dropoffAddress))
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
              Spacer(minLength: 4)
              if let price = context.state.priceLabel {
                Text(price).font(.caption2).bold()
              }
            }
          }
        }
      } compactLeading: {
        PickarsMark(size: 22)
      } compactTrailing: {
        compactTrailing(context.state)
      } minimal: {
        PickarsMark(size: 20)
      }
      .widgetURL(URL(string: context.attributes.deepLink))
      .keylineTint(pickarsRed)
    }
  }
}

// MARK: - Lock Screen / Notification Centre

@available(iOS 16.1, *)
private struct LockScreenCard: View {
  let attributes: PickarsDeliveryAttributes
  let state: PickarsDeliveryState

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top, spacing: 10) {
        PickarsAppIcon(stage: state.stage, size: 40)

        VStack(alignment: .leading, spacing: 2) {
          Text(state.headline)
            .font(.subheadline).bold()
            .foregroundStyle(.white)
            .lineLimit(1)
          if !state.detail.isEmpty {
            Text(state.detail)
              .font(.caption)
              .foregroundStyle(.white.opacity(0.7))
              .lineLimit(2)
          }
        }

        Spacer(minLength: 6)
        etaBadge(state)
      }

      StageBar(stage: state.stage)

      // Route: pickup → drop-off, one line each.
      HStack(spacing: 6) {
        routeDot(pickarsRed)
        Text(shortAddress(attributes.pickupAddress))
          .font(.caption2)
          .foregroundStyle(.white.opacity(0.75))
          .lineLimit(1)
        Image(systemName: "arrow.right")
          .font(.system(size: 8, weight: .bold))
          .foregroundStyle(.white.opacity(0.4))
        routeDot(.white.opacity(0.6))
        Text(shortAddress(attributes.dropoffAddress))
          .font(.caption2)
          .foregroundStyle(.white.opacity(0.75))
          .lineLimit(1)
      }

      HStack(spacing: 8) {
        if attributes.stopCount > 1 {
          tag(
            attributes.deliveryMode == "multi_pickup"
              ? "\(attributes.stopCount) pickups" : "\(attributes.stopCount) stops")
        }
        if let tracking = attributes.trackingId { tag(tracking) }
        if state.stage == .draft { tag("Tap to finish") }
        Spacer(minLength: 0)
        if let price = state.priceLabel {
          Text(price)
            .font(.caption).bold()
            .foregroundStyle(state.isPaid == true ? .green : .white)
        }
      }
    }
    .padding(14)
  }

  private func routeDot(_ color: Color) -> some View {
    Circle().fill(color).frame(width: 5, height: 5)
  }

  private func tag(_ text: String) -> some View {
    Text(text)
      .font(.system(size: 10, weight: .semibold))
      .foregroundStyle(.white.opacity(0.85))
      .padding(.horizontal, 7)
      .padding(.vertical, 3)
      .background(Capsule().fill(.white.opacity(0.12)))
  }
}

// MARK: - Shared bits

/// Five segments: searching → assigned → at pickup → in transit → delivered.
@available(iOS 16.1, *)
private struct StageBar: View {
  let stage: PickarsDeliveryStage

  var body: some View {
    GeometryReader { geo in
      ZStack(alignment: .leading) {
        Capsule().fill(.white.opacity(0.18))
        Capsule()
          .fill(stage == .cancelled ? Color.orange : pickarsRed)
          .frame(width: max(6, geo.size.width * stage.progress))
      }
    }
    .frame(height: 4)
  }
}

/// The trailing badge: a live countdown when an absolute ETA is known (no push
/// needed to keep it ticking), otherwise a plain minute count or the stage.
@available(iOS 16.1, *)
@ViewBuilder
private func etaBadge(_ state: PickarsDeliveryState) -> some View {
  if let etaAt = state.etaAt, !state.stage.isTerminal, etaAt > Date() {
    VStack(spacing: 0) {
      Text(etaAt, style: .timer)
        .font(.system(size: 15, weight: .bold, design: .rounded))
        .monospacedDigit()
        .foregroundStyle(.white)
      Text("ETA").font(.system(size: 9)).foregroundStyle(.white.opacity(0.6))
    }
  } else if let minutes = state.etaMinutes, !state.stage.isTerminal {
    VStack(spacing: 0) {
      Text("\(minutes)")
        .font(.system(size: 15, weight: .bold, design: .rounded))
        .foregroundStyle(.white)
      Text("min").font(.system(size: 9)).foregroundStyle(.white.opacity(0.6))
    }
  } else if state.stage == .searching, let seconds = state.searchSeconds {
    VStack(spacing: 0) {
      Text("\(seconds)s")
        .font(.system(size: 13, weight: .bold, design: .rounded))
        .foregroundStyle(.white)
      Text("searching").font(.system(size: 9)).foregroundStyle(.white.opacity(0.6))
    }
  } else if state.stage == .delivered {
    Image(systemName: "checkmark.seal.fill").foregroundStyle(.green)
  } else if state.stage == .cancelled {
    Image(systemName: "xmark.circle.fill").foregroundStyle(.orange)
  }
}

@available(iOS 16.1, *)
@ViewBuilder
private func compactTrailing(_ state: PickarsDeliveryState) -> some View {
  if let etaAt = state.etaAt, !state.stage.isTerminal, etaAt > Date() {
    Text(etaAt, style: .timer).monospacedDigit().font(.caption2).foregroundStyle(.white)
  } else if let minutes = state.etaMinutes, !state.stage.isTerminal {
    Text("\(minutes)m").font(.caption2).bold()
  } else if state.stage == .searching {
    ProgressView().progressViewStyle(.circular).tint(pickarsRed).scaleEffect(0.6)
  } else if state.stage == .delivered {
    Image(systemName: "checkmark").foregroundStyle(.green)
  }
}

/// "12 Olu Obasanjo Road, Port Harcourt, Rivers, Nigeria" → "12 Olu Obasanjo Road".
/// Google addresses are far too long for a Lock Screen row.
private func shortAddress(_ address: String) -> String {
  let first = address.split(separator: ",").first.map(String.init) ?? address
  let trimmed = first.trimmingCharacters(in: .whitespaces)
  return trimmed.isEmpty ? "Address pending" : trimmed
}


// MARK: - Brand

/// The Pickars "P" on its own (white bowl, red stem), for the black pill of
/// the Dynamic Island. Image lives in this extension's Assets.xcassets.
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

/// The full app icon with the current stage as a small badge in its corner,
/// so the brand and the stage are both readable at a glance.
@available(iOS 16.1, *)
private struct PickarsAppIcon: View {
  let stage: PickarsDeliveryStage
  let size: CGFloat
  var body: some View {
    Image("PickarsIcon")
      .resizable()
      .interpolation(.high)
      .scaledToFit()
      .frame(width: size, height: size)
      .clipShape(RoundedRectangle(cornerRadius: size * 0.24, style: .continuous))
      .overlay(alignment: .bottomTrailing) {
        Image(systemName: stage.symbol)
          .font(.system(size: size * 0.26, weight: .bold))
          .foregroundStyle(.white)
          .frame(width: size * 0.46, height: size * 0.46)
          .background(Circle().fill(pickarsRed))
          .overlay(Circle().stroke(Color.black, lineWidth: 1.5))
          .offset(x: size * 0.14, y: size * 0.14)
      }
      .accessibilityLabel("Pickars")
  }
}
