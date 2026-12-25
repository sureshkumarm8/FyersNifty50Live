import Foundation
import NiftyEngine

/// What the screens draw — the iPhone twin of Android's `WatchUi` (data/WatchRepository.kt).
struct WatchUi {
    enum Mode: Equatable {
        case idle
        case live
        case replay(day: String, speed: Int, progress: Double, finished: Bool)
    }
    var mode: Mode = .idle
    var now: Int64 = Clock.nowMs()
    var decision: DayDecision?
    var spot: Double?
    var open: Double?
    var walls: WallsAt?
    var events: [SetupEvent] = []
    var firstGo: FirstGo?
    var shadow: Shadow?
    var alerts: [WatchAlert] = []
    var ticksToday: Int = 0
    var sparkline: [Double] = []
    var goSkippedBarAt: Int64?

    var isReplay: Bool { if case .replay = mode { return true } else { return false } }
}

/// Where alerts go (notifications, the in-app banner). `practice` = a replayed day.
protocol AlertRouting: AnyObject {
    func route(_ alert: WatchAlert, decision: DayDecision, practice: Bool)
}

/**
 * THE iPHONE'S WATCH LOOP — the twin of Android's WatchRepository. It owns the shared Kotlin
 * `Watcher` (the same engine the golden tests prove identical to the Mac's TypeScript), feeds it
 * ticks (live or a replayed day) and publishes `WatchUi` for SwiftUI.
 *
 * Threading: everything here runs on the main actor. The engine is fast (well under a millisecond
 * per tick); heavier work (the Manual snapshot, network) runs in detached tasks that hop back here.
 */
@MainActor
final class WatchModel: ObservableObject {
    static let shared = WatchModel()

    @Published private(set) var ui = WatchUi()

    /// The replayed days shipped in the bundle (android-app/app/src/main/assets, newest first).
    let replayDays = ["2026-12-24", "2026-12-23", "2026-12-15"]

    weak var alertRouter: AlertRouting?
    private(set) var watcher: Watcher
    private var alerts: [WatchAlert] = []
    private var replayTask: Task<Void, Never>?
    private var speed = 30

    private init() {
        watcher = AppBridge.shared.makeWatcher { _ in }
        watcher = makeWatcher()
    }

    private func makeWatcher() -> Watcher {
        AppBridge.shared.makeWatcher { [weak self] alert in
            // the engine calls back synchronously from onTick/onClock, which we only call on the main actor
            MainActor.assumeIsolated { self?.onAlert(alert) }
        }
    }

    private func onAlert(_ a: WatchAlert) {
        alerts.insert(a, at: 0)
        if alerts.count > 30 { alerts.removeLast() }
        // the decision at the moment of the alert (the published one is a moment old)
        alertRouter?.route(a, decision: watcher.decision(now: a.at), practice: ui.isReplay)
    }

    /// Rebuild `ui` from the watcher.
    func publish(mode: WatchUi.Mode, now: Int64) {
        let w = watcher
        let ticks = w.ticks as! [Tick]
        let bars = w.bars as! [Bar]
        var u = WatchUi()
        u.mode = mode
        u.now = now
        u.decision = w.decision(now: now)
        u.spot = ticks.last?.spot
        u.open = ticks.last(where: { $0.open != nil })?.open.value ?? ticks.first?.spot
        u.walls = w.walls
        u.events = Array((w.events as! [SetupEvent]).suffix(80).reversed())
        u.firstGo = w.firstGo
        u.shadow = w.shadow
        u.alerts = alerts
        u.ticksToday = ticks.count
        u.sparkline = bars.suffix(120).map { $0.c }
        u.goSkippedBarAt = w.goSkippedBarAt.value
        ui = u
        didPublish?(u)
    }

    /// Extra work after each publish (the Manual snapshot, presence...). Set by the feature that needs it.
    var didPublish: ((WatchUi) -> Void)?

    // MARK: - Trade choices (the user places orders in Paytm; the app only records the choice)

    func logTrade(side: Side, entry: Double?, stop: Double?, target: Double?) {
        let now = ui.now
        if let g = watcher.firstGo, watcher.goSkippedBarAt.value == g.barAt, side == g.side { return } // one choice per GO
        watcher.logTrade(side: side, entry: entry.kotlin, stop: stop.kotlin, target: target.kotlin, at: now)
        onTradeLogged?(side, entry, stop, target, now)
        publish(mode: ui.mode, now: now)
    }

    func skipGo(reason: String? = nil) {
        guard let g = watcher.firstGo else { return }
        guard watcher.skipGo(barAt: g.barAt.kotlin) else { return }
        onGoSkipped?(g, reason, ui.now)
        publish(mode: ui.mode, now: ui.now)
    }

    func closeTrade() {
        let t = watcher.ticket
        watcher.closeTrade()
        if let t { onTradeClosed?(t, ui.now) }
        publish(mode: ui.mode, now: ui.now)
    }

    /// Hooks for persistence and sync (live mode only; replay = practice). Set by the live/sync layer.
    var onTradeLogged: ((Side, Double?, Double?, Double?, Int64) -> Void)?
    var onGoSkipped: ((FirstGo, String?, Int64) -> Void)?
    var onTradeClosed: ((TradeTicket, Int64) -> Void)?

    // MARK: - Live feed (driven by the live layer: LiveWatch)

    /// Start a live day from the saved ticks/ticket/alerts (no alerts re-raised), then continue live.
    func beginLive(savedTicks: [Tick], ticket: TradeTicket?, alertsSent: Set<String>, goSkippedBarAt: Int64?) {
        stopReplay(publishIdle: false)
        alerts.removeAll()
        watcher = makeWatcher()
        let now = Clock.nowMs()
        watcher.restore(saved: savedTicks, now: now, savedTicket: ticket, alertsAlreadySent: alertsSent)
        watcher.restoreGoSkip(barAt: goSkippedBarAt?.kotlin)
        publish(mode: .live, now: now)
    }

    func liveTick(_ tick: Tick) {
        guard ui.mode == .live else { return }
        let now = Clock.nowMs()
        watcher.onTick(tick: tick, now: now)
        publish(mode: .live, now: now)
    }

    func liveClock() {
        guard ui.mode == .live else { return }
        let now = Clock.nowMs()
        watcher.onClock(now: now)
        publish(mode: .live, now: now)
    }

    func endLive() {
        guard ui.mode == .live else { return }
        publish(mode: .idle, now: Clock.nowMs())
    }

    // MARK: - Replay (practice on a recorded day; nothing is journaled or synced)

    func setSpeed(_ s: Int) { speed = min(max(s, 1), 600) }

    func startReplay(day: String, speed s: Int = 30, jumpToGo: Bool = false) {
        guard ui.mode != .live else { return }
        guard let ticks = Self.loadReplayDay(day), let first = ticks.first, let last = ticks.last else { return }
        replayTask?.cancel()
        speed = s
        alerts.removeAll()
        watcher = makeWatcher()
        // jump: run a dry watcher over the day to find the GO, then fast-forward to 90 s before it
        let goAt: Int64? = jumpToGo ? {
            let dry = AppBridge.shared.makeWatcher { _ in }
            for t in ticks { dry.onTick(tick: t, now: t.t + 3_000) }
            return dry.firstGo?.confirmedAt
        }() : nil
        let start = first.t - 60_000, end = last.t + 120_000
        replayTask = Task { [weak self] in
            var clock = start
            var i = 0
            while !Task.isCancelled, clock < end {
                guard let self else { return }
                let fast = goAt.map { clock < $0 - 90_000 } ?? false
                clock += fast ? 30_000 : 1_000
                while i < ticks.count, ticks[i].t + 3_000 <= clock {
                    self.watcher.onTick(tick: ticks[i], now: ticks[i].t + 3_000); i += 1
                }
                if (clock / 1000) % 30 == 0 { self.watcher.onClock(now: clock) }
                if !fast || i % 20 == 0 {
                    self.publish(mode: .replay(day: day, speed: fast ? 999 : self.speed, progress: Double(clock - start) / Double(end - start), finished: false), now: clock)
                }
                try? await Task.sleep(nanoseconds: fast ? 4_000_000 : UInt64(max(1, 1000 / self.speed)) * 1_000_000)
            }
            guard let self, !Task.isCancelled else { return }
            self.publish(mode: .replay(day: day, speed: self.speed, progress: 1, finished: true), now: clock)
        }
    }

    func stopReplay(publishIdle: Bool = true) {
        guard ui.isReplay || replayTask != nil else { return }
        replayTask?.cancel(); replayTask = nil
        guard publishIdle else { return }
        alerts.removeAll()
        watcher = makeWatcher()
        publish(mode: .idle, now: Clock.nowMs())
    }

    /// A bundled replay day: <day>.ticks.jsonl.gz → ticks, parsed by the shared Kotlin code.
    nonisolated static func loadReplayDay(_ day: String) -> [Tick]? {
        guard let url = Bundle.main.url(forResource: "\(day).ticks.jsonl", withExtension: "gz"),
              let gz = try? Data(contentsOf: url), let plain = try? Gzip.gunzip(gz),
              let text = String(data: plain, encoding: .utf8) else { return nil }
        let ticks = AppBridge.shared.parseTicks(text: text)
        return ticks.isEmpty ? nil : ticks
    }
}
