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
    var longStage: Stage = .idle
    var shortStage: Stage = .idle
    var events: [SetupEvent] = []
    var firstGo: FirstGo?
    var shadow: Shadow?
    var alerts: [WatchAlert] = []
    var ticksToday: Int = 0
    var sparkline: [Double] = []
    var peer: PeerPresence?
    var goSkippedBarAt: Int64?
    var liveStatus: String = ""
    var lastLiveTickAtMs: Int64?
    var openTrade: TradeRecordDTO?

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
    /// Fired only for `TradeAlertState.timeCheck` (engine already rings STOP/TARGET/TRAIL/TIME EXIT).
    var onTradeWatchAlert: ((TradeAlertEvent, Bool) -> Void)?

    private(set) var watcher: Watcher
    private var alerts: [WatchAlert] = []
    private var replayTask: Task<Void, Never>?
    private var speed = 30
    private var peer: PeerPresence?
    private var liveStatus: String = ""
    private var lastLiveTickAtMs: Int64?
    private var stopHitDay: String?
    private var tradeWatchAlerts = TradeWatchAlerts(initialSent: [], initialTradeKey: nil)
    private let dayStore: DayStateStore
    private let tickStore: TickStore
    let trades: TradeRecorder

    /// Optional hook to post sync events (wired by LiveWatch; injectable in tests).
    var syncEventPoster: ((String, String) -> Void)?

    init(dayStore: DayStateStore = .shared, tickStore: TickStore = .shared, trades: TradeRecorder = .shared) {
        self.dayStore = dayStore
        self.tickStore = tickStore
        self.trades = trades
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
        let day = AppBridge.shared.istDate(t: a.at)
        let isLive = ui.mode == .live
        if isLive {
            dayStore.saveSent(watcher.sentOnce(), day: day)
        }
        if a.kind == .go, let g = watcher.firstGo {
            trades.recordGo(
                day: day, at: a.at, barAt: g.barAt, side: g.side, wall: g.wall,
                entry: g.entry, stop: g.stop, target: g.target, validUntil: g.validUntil,
                persist: isLive
            )
        } else if a.kind == .trade, let kind = TradeLog.shared.alertKindFromTitle(title: a.title) {
            let spot = (watcher.ticks as! [Tick]).last?.spot
            trades.recordAlert(
                day: day, at: a.at, kind: kind, spot: spot,
                text: a.body.isEmpty ? a.title : a.body,
                persist: isLive
            )
        }
        // the decision at the moment of the alert (the published one is a moment old)
        alertRouter?.route(a, decision: watcher.decision(now: a.at), practice: ui.isReplay)
    }

    /// Rebuild `ui` from the watcher.
    func publish(mode: WatchUi.Mode, now: Int64) {
        let w = watcher
        let ticks = w.ticks as! [Tick]
        let bars = w.bars as! [Bar]
        let setupEvents = w.events as! [SetupEvent]
        let stageFor: (Side) -> Stage = { side in
            guard let ev = setupEvents.last(where: { $0.side == side }) else { return .idle }
            return (ev.stage == .confirmed || ev.stage == .failed) ? .idle : ev.stage
        }
        let day: String = {
            if case .replay(let d, _, _, _) = mode { return d }
            return AppBridge.shared.istDate(t: now)
        }()
        let practice: Bool = { if case .replay = mode { return true } else { return false } }()
        trades.refresh(day: day, ticks: ticks, bars: bars, ticket: w.ticket, now: now, practice: practice)
        var u = WatchUi()
        u.mode = mode
        u.now = now
        u.decision = w.decision(now: now)
        u.spot = ticks.last?.spot
        u.open = ticks.last(where: { $0.open != nil })?.open.value ?? ticks.first?.spot
        u.walls = w.walls
        u.longStage = stageFor(.long_)
        u.shortStage = stageFor(.short_)
        u.events = Array(setupEvents.suffix(80).reversed())
        u.firstGo = w.firstGo
        u.shadow = w.shadow
        u.alerts = alerts
        u.ticksToday = ticks.count
        u.sparkline = bars.suffix(120).map { $0.c }
        u.peer = peer
        u.goSkippedBarAt = w.goSkippedBarAt.value
        u.liveStatus = liveStatus
        u.lastLiveTickAtMs = lastLiveTickAtMs
        u.openTrade = trades.ui.openTrade
        ui = u
        didPublish?(u)
    }

    /// Extra work after each publish (the Manual snapshot, presence...). Set by the feature that needs it.
    var didPublish: ((WatchUi) -> Void)?

    // MARK: - Trade choices (the user places orders in Paytm; the app only records the choice)

    func logTrade(side: Side, entry: Double?, stop: Double?, target: Double?) {
        let now = ui.now
        let g = watcher.firstGo
        if let g, watcher.goSkippedBarAt.value == g.barAt, side == g.side { return } // one choice per GO
        let onPlan = g.map { side == $0.side && now >= $0.barAt && now <= $0.validUntil } ?? false
        let goBarAt: Int64? = g.flatMap { (side == $0.side && now >= $0.barAt) ? $0.barAt : nil }
        watcher.logTrade(side: side, entry: entry.kotlin, stop: stop.kotlin, target: target.kotlin, at: now)
        let isLive = ui.mode == .live
        let day = AppBridge.shared.istDate(t: now)
        trades.recordEntered(
            day: day, at: now, side: side, entry: entry, stop: stop, target: target,
            goBarAt: goBarAt, onPlan: onPlan, persist: isLive
        )
        if isLive {
            dayStore.saveTicket(watcher.ticket, day: day)
            let dataJson = SyncBridge.shared.tradeOpenDataJson(side: side, entry: entry.kotlin, stop: stop.kotlin, target: target.kotlin, loggedAt: now)
            syncEventPoster?("TRADE_OPEN", dataJson)
        }
        onTradeLogged?(side, entry, stop, target, now)
        publish(mode: ui.mode, now: now)
    }

    func skipGo(reason: String? = nil) {
        guard let g = watcher.firstGo else { return }
        guard watcher.skipGo(barAt: g.barAt.kotlin) else { return }
        let now = ui.now
        let isLive = ui.mode == .live
        let day = AppBridge.shared.istDate(t: now)
        trades.recordSkip(day: day, at: now, barAt: g.barAt, side: g.side, reason: reason, persist: isLive)
        if isLive {
            dayStore.saveGoSkip(barAt: g.barAt, reason: reason, day: day)
            let dataJson = SyncBridge.shared.goSkipDataJson(side: g.side, barAt: g.barAt, reason: reason)
            syncEventPoster?("GO_SKIP", dataJson)
        }
        onGoSkipped?(g, reason, now)
        publish(mode: ui.mode, now: now)
    }

    func closeTrade() {
        let t = watcher.ticket
        let wasOpen = t != nil && !t!.closed
        let exitAt = ui.mode == .live ? Clock.nowMs() : ui.now
        let lastSpot = (watcher.ticks as! [Tick]).last?.spot
        watcher.closeTrade()
        if wasOpen {
            trades.recordExit(
                day: AppBridge.shared.istDate(t: exitAt), at: exitAt,
                spot: lastSpot, reason: "USER", persist: ui.mode == .live
            )
        }
        if ui.mode == .live {
            let day = AppBridge.shared.istDate(t: exitAt)
            dayStore.saveTicket(watcher.ticket, day: day)
            if let t {
                let dataJson = SyncBridge.shared.tradeCloseDataJson(loggedAt: t.loggedAt, closedAt: exitAt)
                syncEventPoster?("TRADE_CLOSE", dataJson)
            }
        }
        if let t { onTradeClosed?(t, exitAt) }
        publish(mode: ui.mode, now: exitAt)
    }

    /// Notification action "I entered" (works even after a process relaunch).
    func enterGoFromNotification(side: Side, entry: Double?, stop: Double?, target: Double?, wall: Double, barAt: Int64, confirmedAt: Int64) {
        let now = ui.mode == .live ? Clock.nowMs() : ui.now
        let day = AppBridge.shared.istDate(t: now)
        if ui.mode == .live || !ui.isReplay {
            if dayStore.loadGoSkip(day: day) == barAt || watcher.goSkippedBarAt.value == barAt { return }
            let entryVal = entry ?? 0.0
            let stopVal = stop ?? 0.0
            let targetVal = target ?? 0.0
            let validUntil = confirmedAt + Plan.shared.GO_VALID_MS
            let chaseLimit = entryVal + (side.isLong ? 1.0 : -1.0) * Plan.shared.CHASE_PTS
            let timeExitAt = confirmedAt + Plan.shared.TIME_EXIT_MS
            let existingGo = watcher.firstGo ?? FirstGo(
                side: side,
                wall: wall,
                entry: entryVal,
                stop: stopVal,
                target: targetVal,
                barAt: barAt,
                confirmedAt: confirmedAt,
                validUntil: validUntil,
                chaseLimit: chaseLimit,
                timeExitAt: timeExitAt,
                outcome: nil
            )
            if watcher.ticket == nil {
                watcher.logTrade(side: side, entry: entry.kotlin, stop: stop.kotlin, target: target.kotlin, at: now)
                dayStore.saveTicket(watcher.ticket, day: day)
                let onPlan = now >= existingGo.barAt && now <= existingGo.validUntil
                trades.recordGo(
                    day: day, at: existingGo.confirmedAt, barAt: existingGo.barAt, side: existingGo.side,
                    wall: existingGo.wall, entry: existingGo.entry, stop: existingGo.stop,
                    target: existingGo.target, validUntil: existingGo.validUntil,
                    persist: true, forcePersist: true
                )
                trades.recordEntered(
                    day: day, at: now, side: side, entry: entry, stop: stop, target: target,
                    goBarAt: barAt, onPlan: onPlan, persist: true, forcePersist: true
                )
                let dataJson = SyncBridge.shared.tradeOpenDataJson(side: side, entry: entry.kotlin, stop: stop.kotlin, target: target.kotlin, loggedAt: now)
                syncEventPoster?("TRADE_OPEN", dataJson)
                onTradeLogged?(side, entry, stop, target, now)
            }
        } else {
            if watcher.goSkippedBarAt.value == barAt { return }
            if watcher.ticket == nil {
                let onPlan = now >= barAt && now <= confirmedAt + Plan.shared.GO_VALID_MS
                watcher.logTrade(side: side, entry: entry.kotlin, stop: stop.kotlin, target: target.kotlin, at: now)
                trades.recordEntered(
                    day: day, at: now, side: side, entry: entry, stop: stop, target: target,
                    goBarAt: barAt, onPlan: onPlan, persist: false
                )
                onTradeLogged?(side, entry, stop, target, now)
            }
        }
        publish(mode: ui.mode, now: now)
    }

    /// Notification action "Skip" (works even after a process relaunch).
    func skipGoFromNotification(side: Side, barAt: Int64, reason: String?) {
        let now = ui.mode == .live ? Clock.nowMs() : ui.now
        let day = AppBridge.shared.istDate(t: now)
        if ui.mode == .live || !ui.isReplay {
            if dayStore.loadTicket(day: day) != nil || watcher.ticket != nil { return }
            if dayStore.loadGoSkip(day: day) != nil { return }
            dayStore.saveGoSkip(barAt: barAt, reason: reason, day: day)
            _ = watcher.skipGo(barAt: barAt.kotlin)
            trades.recordSkip(day: day, at: now, barAt: barAt, side: side, reason: reason, persist: true, forcePersist: true)
            let dataJson = SyncBridge.shared.goSkipDataJson(side: side, barAt: barAt, reason: reason)
            syncEventPoster?("GO_SKIP", dataJson)
        } else {
            if watcher.skipGo(barAt: barAt.kotlin) {
                trades.recordSkip(day: day, at: now, barAt: barAt, side: side, reason: reason, persist: false)
            }
        }
        publish(mode: ui.mode, now: now)
    }

    /// Hooks for persistence and sync (live mode only; replay = practice). Set by the live/sync layer.
    var onTradeLogged: ((Side, Double?, Double?, Double?, Int64) -> Void)?
    var onGoSkipped: ((FirstGo, String?, Int64) -> Void)?
    var onTradeClosed: ((TradeTicket, Int64) -> Void)?

    // MARK: - Live feed (driven by the live layer: LiveWatch)

    /// Restore today's saved ticks, ticket, sent alerts, skip, stop-hit flag, and trade alerts, then start live.
    func beginLiveFromDisk(nowMs: Int64 = Clock.nowMs()) {
        let day = AppBridge.shared.istDate(t: nowMs)
        let savedTicks = tickStore.read(day: day)
        let ticket = dayStore.loadTicket(day: day)
        let sent = dayStore.loadSent(day: day)
        let skipped = dayStore.loadGoSkip(day: day)
        stopHitDay = dayStore.loadStopHitDay(day: day)
        let ta = dayStore.loadTradeAlerts(day: day)
        tradeWatchAlerts.restore(key: ta.key, sent: ta.sent, lastExit: ta.lastExit, guardFired: ta.guardFired)
        trades.resetToLiveDay(day: day)
        beginLive(savedTicks: savedTicks, ticket: ticket, alertsSent: sent, goSkippedBarAt: skipped)
    }

    /// Start a live day from the saved ticks/ticket/alerts (no alerts re-raised), then continue live.
    func beginLive(savedTicks: [Tick], ticket: TradeTicket?, alertsSent: Set<String>, goSkippedBarAt: Int64?) {
        stopReplay(publishIdle: false)
        alerts.removeAll()
        watcher = makeWatcher()
        let now = Clock.nowMs()
        lastLiveTickAtMs = savedTicks.last?.t
        watcher.restore(saved: savedTicks, now: now, savedTicket: ticket, alertsAlreadySent: alertsSent)
        watcher.restoreGoSkip(barAt: goSkippedBarAt?.kotlin)
        liveStatus = savedTicks.isEmpty ? "Starting…" : "\(savedTicks.count) readings restored"
        publish(mode: .live, now: now)
    }

    func liveTick(_ tick: Tick) {
        liveTick(tick, status: liveStatus)
    }

    func liveTick(_ tick: Tick, status: String) {
        guard ui.mode == .live else { return }
        liveStatus = status
        lastLiveTickAtMs = tick.t
        tickStore.append(tick)
        let now = Clock.nowMs()
        watcher.onTick(tick: tick, now: now)
        evaluateTradeWatch(now: now, isReplay: false)
        publish(mode: .live, now: now)
    }

    func liveClock() {
        liveClock(status: liveStatus)
    }

    func liveClock(status: String) {
        liveStatus = status
        guard ui.mode == .live else { return }
        let now = Clock.nowMs()
        watcher.onClock(now: now)
        evaluateTradeWatch(now: now, isReplay: false)
        publish(mode: .live, now: now)
    }

    func setLiveStatus(_ status: String) {
        liveStatus = status
        if ui.mode == .live {
            publish(mode: .live, now: Clock.nowMs())
        }
    }

    func endLive() {
        guard ui.mode == .live else { return }
        liveStatus = ""
        publish(mode: .idle, now: Clock.nowMs())
    }

    // MARK: - Sync helpers (network runs off main actor in LiveWatch)

    struct SyncSnapshot {
        let feedLive: Bool
        let lastTickAt: Int64?
        let ticks: Int
        let decisionState: String
        let decisionTitle: String
        let goDataToPost: String?
    }

    func makeSyncSnapshot(nowMs: Int64 = Clock.nowMs()) -> SyncSnapshot {
        let w = watcher
        let ticks = w.ticks as! [Tick]
        let last = ticks.last
        let d = w.decision(now: nowMs)
        var goData: String? = nil
        if let g = w.firstGo, !w.goFromRemote, w.markOnce(key: "sync-go") {
            if ui.mode == .live {
                dayStore.saveSent(w.sentOnce(), day: AppBridge.shared.istDate(t: nowMs))
            }
            goData = SyncBridge.shared.goDataJson(side: g.side, wall: g.wall, entry: g.entry, stop: g.stop, target: g.target, barAt: g.barAt)
        }
        let feedLive = last.map { nowMs - $0.t <= 90_000 } ?? false
        return SyncSnapshot(
            feedLive: feedLive,
            lastTickAt: last?.t,
            ticks: ticks.count,
            decisionState: d.state.name,
            decisionTitle: d.title,
            goDataToPost: goData
        )
    }

    @discardableResult
    func applyRemoteEvent(_ eventJson: String, nowMs: Int64 = Clock.nowMs()) -> String {
        let applied = SyncBridge.shared.applyEvent(watcher: watcher, eventJson: eventJson, now: nowMs)
        let day = AppBridge.shared.istDate(t: nowMs)
        if ui.mode == .live {
            switch applied {
            case "TICKET":
                dayStore.saveTicket(watcher.ticket, day: day)
                if let tk = watcher.ticket {
                    if !tk.closed {
                        let g = watcher.firstGo
                        let onPlan = g.map { tk.side == $0.side && tk.loggedAt >= $0.barAt && tk.loggedAt <= $0.validUntil } ?? false
                        let goBarAt: Int64? = g.flatMap { (tk.side == $0.side && tk.loggedAt >= $0.barAt) ? $0.barAt : nil }
                        trades.recordEntered(
                            day: day, at: tk.loggedAt, side: tk.side,
                            entry: tk.entry.value, stop: tk.stop.value, target: tk.target.value,
                            goBarAt: goBarAt, onPlan: onPlan, persist: true
                        )
                    } else if trades.hasEntered(at: tk.loggedAt) && !trades.hasExit(atOrAfter: tk.loggedAt) {
                        let spot = (watcher.ticks as! [Tick]).last?.spot
                        trades.recordExit(day: day, at: nowMs, spot: spot, reason: "USER", persist: true)
                    }
                }
            case "SKIP":
                dayStore.saveGoSkip(barAt: watcher.goSkippedBarAt.value, reason: nil, day: day)
                if let g = watcher.firstGo {
                    trades.recordSkip(day: day, at: nowMs, barAt: g.barAt, side: g.side, reason: nil, persist: true)
                }
            case "GO":
                dayStore.saveSent(watcher.sentOnce(), day: day)
                if let g = watcher.firstGo {
                    trades.recordGo(
                        day: day, at: nowMs, barAt: g.barAt, side: g.side, wall: g.wall,
                        entry: g.entry, stop: g.stop, target: g.target, validUntil: g.validUntil,
                        persist: true
                    )
                }
            default:
                break
            }
        }
        if applied != "NONE" {
            publish(mode: ui.mode, now: nowMs)
        }
        return applied
    }

    func updatePeer(_ presence: PeerPresence?) {
        peer = presence
        if ui.mode == .live {
            publish(mode: .live, now: Clock.nowMs())
        }
    }

    func evaluateTradeWatch(now: Int64, isReplay: Bool) {
        let w = watcher
        guard let t = w.ticket, !t.closed else { return }
        let watched = WatchedTrade(side: t.side, entry: t.entry, stop: t.stop, target: t.target, at: t.loggedAt.kotlin)
        let bars = w.bars as! [Bar]
        let lastBar = bars.last(where: { $0.t + 60_000 <= now })
        let pair: KotlinPair<KotlinLong, KotlinDouble>? = lastBar.map { KotlinPair(first: $0.t.kotlin, second: $0.c.kotlin) }
        let ticks = w.ticks as! [Tick]
        let spot = ticks.last?.spot
        let guardState = ManualEngine.shared.stopGuard(w: watched, lastClosedBar: pair, spot: spot.kotlin, now: now)
        let emitted = tradeWatchAlerts.evaluate(watched: watched, guard: guardState, spot: spot.kotlin)
        guard !emitted.isEmpty else { return }
        let day = AppBridge.shared.istDate(t: now)
        for ev in emitted {
            let alertKind: TradeAlertKind = {
                switch ev.state {
                case .stopTouched: return .stopTouched
                case .stopHit: return .stopHit
                case .timeCheck: return .timeCheck
                case .target: return .target
                default: return .timeCheck
                }
            }()
            trades.recordAlert(
                day: day, at: now, kind: alertKind, spot: spot,
                text: ev.body.isEmpty ? ev.title : ev.body,
                persist: !isReplay
            )
            if ev.state == .stopHit && !isReplay {
                stopHitDay = day
                dayStore.saveStopHitDay(day)
            }
            // The engine already rings STOP HIT, TARGET, TRAIL and TIME EXIT; only TIME_CHECK is new info.
            if ev.state == .timeCheck {
                onTradeWatchAlert?(ev, isReplay)
            }
        }
        if !isReplay {
            let sent = tradeWatchAlerts.snapshotSent()
            dayStore.saveTradeAlerts(
                day: day,
                key: tradeWatchAlerts.currentTradeKey(),
                sent: sent,
                lastExit: tradeWatchAlerts.lastExitState,
                guardFired: tradeWatchAlerts.stopGuardFired
            )
        }
    }

    // MARK: - Replay (practice on a recorded day; nothing is journaled or synced)

    func setSpeed(_ s: Int) { speed = min(max(s, 1), 600) }

    func startReplay(day: String, speed s: Int = 30, jumpToGo: Bool = false) {
        guard ui.mode != .live else { return }
        guard let ticks = Self.loadReplayDay(day), let first = ticks.first, let last = ticks.last else { return }
        replayTask?.cancel()
        speed = s
        alerts.removeAll()
        tradeWatchAlerts.restore(key: nil, sent: [], lastExit: nil, guardFired: false)
        trades.resetForReplay(day: day)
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
                    self.watcher.onTick(tick: ticks[i], now: ticks[i].t + 3_000)
                    self.evaluateTradeWatch(now: ticks[i].t + 3_000, isReplay: true)
                    i += 1
                }
                if (clock / 1000) % 30 == 0 {
                    self.watcher.onClock(now: clock)
                    self.evaluateTradeWatch(now: clock, isReplay: true)
                }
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
        trades.resetToLiveDay(day: AppBridge.shared.istDate(t: Clock.nowMs()))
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
