//  PickarsLiveActivityBundle.swift — entry point of the widget extension.
//
//  This target is created and embedded by plugins/withPickarsLiveActivity.js
//  at prebuild time; nothing here is checked into ios/ (which is generated).

import SwiftUI
import WidgetKit

@main
struct PickarsLiveActivityBundle: WidgetBundle {
  var body: some Widget {
    if #available(iOS 16.1, *) {
      PickarsDeliveryLiveActivity()
    }
  }
}
