import SwiftUI

/// The menu, grouped as on Android (ui/Destinations.kt). Each feature adds its case here and its view
/// in `AppShell.screen(for:)`.
enum Dest: String, CaseIterable, Identifiable {
    case decision, today, ready, fromTheMac, replay, paytmLogin, settings

    var id: String { rawValue }

    enum Group: String, CaseIterable { case trade = "TRADE", market = "MARKET", research = "RESEARCH", system = "SYSTEM" }

    var label: String {
        switch self {
        case .decision: return "Decision"
        case .today: return "Today"
        case .ready: return "Watch setup"
        case .fromTheMac: return "From the Mac"
        case .replay: return "Replay a day"
        case .paytmLogin: return "Paytm login"
        case .settings: return "App settings"
        }
    }
    var icon: String {
        switch self {
        case .decision: return "bolt.fill"
        case .today: return "chart.line.uptrend.xyaxis"
        case .ready: return "bell.badge.fill"
        case .fromTheMac: return "desktopcomputer"
        case .replay: return "gobackward"
        case .paytmLogin: return "person.badge.key.fill"
        case .settings: return "gearshape.fill"
        }
    }
    var group: Group {
        switch self {
        case .decision, .today, .ready: return .trade
        case .fromTheMac, .replay: return .research
        case .paytmLogin, .settings: return .system
        }
    }
}
