import SwiftUI

/// The menu, grouped and ordered as on Android (ui/Destinations.kt). Each feature adds its case here and its
/// view in `AppShell.screen(for:)`. Case order = drawer order within a group.
enum Dest: String, CaseIterable, Identifiable {
    case decision, agent, trades, today, ready, manual, paperTwin, journal
    case cockpit, stocks, options, history
    case fromTheMac, preMarket, aiLab, vision, paper, replay
    case paytmLogin, settings, autoTrade, nifty50Ops, webManual, webSettings

    var id: String { rawValue }

    enum Group: String, CaseIterable {
        case trade = "TRADE"
        case market = "MARKET"
        case research = "RESEARCH"
        case system = "SYSTEM"
    }

    var label: String {
        switch self {
        case .decision: return "Decision"
        case .today: return "Today"
        case .ready: return "Watch setup"
        case .fromTheMac: return "From the Mac"
        case .replay: return "Replay a day"
        case .paytmLogin: return "Paytm login"
        case .settings: return "App settings"
        case .manual: return "Manual"
        case .journal: return "Journal"
        case .agent: return "Agent"
        case .trades: return "Trades"
        case .paperTwin: return "Paper twin"
        case .cockpit: return "Cockpit"
        case .stocks: return "Stocks"
        case .options: return "Options"
        case .history: return "History"
        case .preMarket: return "Pre-market"
        case .aiLab: return "AI Lab"
        case .vision: return "Vision"
        case .paper: return "Paper"
        case .webManual: return "Manual (web)"
        case .autoTrade: return "AutoTrade"
        case .nifty50Ops: return "Nifty50Ops"
        case .webSettings: return "Web settings"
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
        case .manual, .journal, .webManual: return "square.and.pencil"
        case .agent, .nifty50Ops: return "cpu"
        case .trades: return "list.bullet.rectangle"
        case .paperTwin, .paper: return "flask.fill"
        case .cockpit: return "square.grid.2x2.fill"
        case .stocks: return "list.bullet"
        case .options: return "chart.bar.fill"
        case .history: return "clock.arrow.circlepath"
        case .preMarket: return "sun.max.fill"
        case .aiLab: return "sparkles"
        case .vision: return "eye.fill"
        case .autoTrade: return "square.3.layers.3d"
        case .webSettings: return "gearshape.fill"
        }
    }

    var group: Group {
        switch self {
        case .decision, .agent, .trades, .today, .ready, .manual, .paperTwin, .journal: return .trade
        case .cockpit, .stocks, .options, .history: return .market
        case .fromTheMac, .preMarket, .aiLab, .vision, .paper, .replay: return .research
        case .paytmLogin, .settings, .autoTrade, .nifty50Ops, .webManual, .webSettings: return .system
        }
    }

    /// Every screen is in the menu (Journal too, as on Android since the Trades work).
    var inMenu: Bool { true }

    /// The web app's `view` for a web screen (`?embed=1&view=<webView>`); nil for native screens.
    var webView: String? {
        switch self {
        case .cockpit: return "summary"
        case .stocks: return "stocks"
        case .options: return "options"
        case .history: return "history"
        case .preMarket: return "premarket"
        case .aiLab: return "ai"
        case .vision: return "vision"
        case .paper: return "paper"
        case .webManual: return "manual"
        case .autoTrade: return "autotrade"
        case .nifty50Ops: return "ops"
        case .webSettings: return "settings"
        default: return nil
        }
    }

    /// Calls endpoints only the Mac's local server has (/api/ops, /api/journal, /api/kill, /api/vision…):
    /// limited from the phone unless the Mac is reachable.
    var needsMac: Bool {
        switch self {
        case .preMarket, .vision, .webManual, .autoTrade, .nifty50Ops: return true
        default: return false
        }
    }
}
