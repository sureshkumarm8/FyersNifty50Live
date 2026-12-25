import SwiftUI

/// The menu, grouped as on Android (ui/Destinations.kt). Each feature adds its case here and its view
/// in `AppShell.screen(for:)`.
enum Dest: String, CaseIterable, Identifiable {
    case decision, replay

    var id: String { rawValue }

    enum Group: String, CaseIterable { case trade = "TRADE", market = "MARKET", research = "RESEARCH", system = "SYSTEM" }

    var label: String {
        switch self {
        case .decision: return "Decision"
        case .replay: return "Replay a day"
        }
    }
    var icon: String {
        switch self {
        case .decision: return "bolt.fill"
        case .replay: return "gobackward"
        }
    }
    var group: Group {
        switch self {
        case .decision: return .trade
        case .replay: return .research
        }
    }
}
