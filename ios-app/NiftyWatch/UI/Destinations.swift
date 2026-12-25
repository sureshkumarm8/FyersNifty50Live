import SwiftUI

/// The menu, grouped as on Android (ui/Destinations.kt). Each feature adds its case here and its view
/// in `AppShell.screen(for:)`.
enum Dest: String, CaseIterable, Identifiable {
    case decision, replay, manual, journal, agent, paperTwin
    case cockpit, stocks, options, history
    case preMarket, aiLab, vision, paper
    case webManual, autoTrade, nifty50Ops, webSettings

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
        case .replay: return "Replay a day"
        case .manual: return "Manual"
        case .journal: return "Journal"
        case .agent: return "Agent"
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
        case .webSettings: return "Settings"
        }
    }

    var icon: String {
        switch self {
        case .decision: return "bolt.fill"
        case .replay: return "gobackward"
        case .manual: return "rectangle.and.pencil.and.ellipsis"
        case .journal: return "book.fill"
        case .agent: return "sparkles"
        case .paperTwin: return "doc.richtext"
        case .cockpit: return "square.grid.2x2"
        case .stocks: return "chart.line.uptrend.xyaxis"
        case .options: return "rectangle.grid.1x2"
        case .history: return "clock.fill"
        case .preMarket: return "sunrise.fill"
        case .aiLab: return "brain.head.profile"
        case .vision: return "eye.fill"
        case .paper: return "newspaper"
        case .webManual: return "rectangle.and.pencil.and.ellipsis"
        case .autoTrade: return "bolt.automatic"
        case .nifty50Ops: return "gear"
        case .webSettings: return "slider.horizontal.3"
        }
    }

    var group: Group {
        switch self {
        case .decision, .replay, .manual, .journal, .agent, .paperTwin: return .trade
        case .cockpit, .stocks, .options, .history: return .market
        case .preMarket, .aiLab, .vision, .paper: return .research
        case .webManual, .autoTrade, .nifty50Ops, .webSettings: return .system
        }
    }
}
