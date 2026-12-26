import Foundation
import NiftyEngine

/// What the Trades screen draws for today (live or replay practice).
/// Twin of Android `WatchRepository.TradesUi`.
struct TradesUi: Equatable {
    var day: String = ""
    var todayRecords: [TradeRecordDTO] = []
    var openTrade: TradeRecordDTO?
    var closedToday: [TradeRecordDTO] = []
    var stopGuardState: String?
    var stopGuardMessage: String?
    var currentSpot: Double?
    var practice: Bool = false
    var now: Int64 = 0
    var historyVersion: Int = 0
}

/**
 * Records per-day trade events through `TradesBridge` event-line builders and builds `TradesUi`
 * strictly via `TradesBridge.records(...)` (never recomputes trade metrics in Swift).
 * Live events persist to `Application Support/trades/<day>.jsonl`; replay stays in memory only.
 */
@MainActor
final class TradeRecorder: ObservableObject {
    static let shared = TradeRecorder()

    @Published private(set) var ui = TradesUi()

    let store: TradeStore
    private let tickStore: TickStore

    private var eventsDay: String?
    private var eventLines: [String] = []
    private var parsedEvents: [TradeEvent] = []
    private var historyVersion: Int = 0

    // Incremental tick JSONL cache so live/replay publishes stay fast.
    private var tickCacheDay: String?
    private var tickCacheCount: Int = 0
    private var tickCacheLastT: Int64 = 0
    private var tickCacheJsonl: String = ""

    init(store: TradeStore = .shared, tickStore: TickStore = .shared) {
        self.store = store
        self.tickStore = tickStore
    }

    func resetToLiveDay(day: String) {
        loadDay(day: day, fromDisk: true)
    }

    func resetForReplay(day: String) {
        loadDay(day: day, fromDisk: false)
    }

    private func loadDay(day: String, fromDisk: Bool) {
        eventsDay = day
        eventLines.removeAll()
        parsedEvents.removeAll()
        clearTickCache()
        if fromDisk {
            let text = store.readJSONL(day: day)
            if !text.isEmpty {
                let lines = text.split(separator: "\n", omittingEmptySubsequences: true).map(String.init)
                for line in lines {
                    if let ev = TradesBridge.shared.parseEvent(line: line) {
                        eventLines.append(line)
                        parsedEvents.append(ev)
                    }
                }
            }
        }
    }

    private func clearTickCache() {
        tickCacheDay = nil
        tickCacheCount = 0
        tickCacheLastT = 0
        tickCacheJsonl = ""
    }

    func hasEntered(at: Int64) -> Bool {
        parsedEvents.contains { ($0 as? TradeEvent.Entered)?.at == at }
    }

    func hasExit(atOrAfter: Int64) -> Bool {
        parsedEvents.contains { ev in
            guard let exit = ev as? TradeEvent.Exit else { return false }
            return exit.at >= atOrAfter
        }
    }

    func recordGo(
        day: String,
        at: Int64,
        barAt: Int64,
        side: Side,
        wall: Double,
        entry: Double,
        stop: Double,
        target: Double,
        validUntil: Int64,
        persist: Bool,
        forcePersist: Bool = false
    ) {
        let shouldPersist = persist || forcePersist
        ensureDay(day, loadFromDisk: shouldPersist)
        if parsedEvents.contains(where: { ($0 as? TradeEvent.Go)?.barAt == barAt }) { return }
        let line = TradesBridge.shared.goEventLine(
            at: at, barAt: barAt, side: side, wall: wall,
            entry: entry, stop: stop, target: target, validUntil: validUntil
        )
        appendEvent(day: day, line: line, persist: shouldPersist)
    }

    func recordSkip(
        day: String,
        at: Int64,
        barAt: Int64,
        side: Side,
        reason: String?,
        persist: Bool,
        forcePersist: Bool = false
    ) {
        let shouldPersist = persist || forcePersist
        ensureDay(day, loadFromDisk: shouldPersist)
        if parsedEvents.contains(where: { ($0 as? TradeEvent.Skip)?.barAt == barAt }) { return }
        let line = TradesBridge.shared.skipEventLine(at: at, barAt: barAt, side: side, reason: reason)
        appendEvent(day: day, line: line, persist: shouldPersist)
    }

    func recordEntered(
        day: String,
        at: Int64,
        side: Side,
        entry: Double?,
        stop: Double?,
        target: Double?,
        goBarAt: Int64?,
        onPlan: Bool,
        persist: Bool,
        forcePersist: Bool = false
    ) {
        let shouldPersist = persist || forcePersist
        ensureDay(day, loadFromDisk: shouldPersist)
        if parsedEvents.contains(where: { ev in
            guard let entered = ev as? TradeEvent.Entered else { return false }
            return entered.at == at && entered.side == side
        }) { return }
        let line = TradesBridge.shared.enteredEventLine(
            at: at, side: side, entry: entry.kotlin, stop: stop.kotlin,
            target: target.kotlin, goBarAt: goBarAt?.kotlin, onPlan: onPlan
        )
        appendEvent(day: day, line: line, persist: shouldPersist)
    }

    func recordAlert(
        day: String,
        at: Int64,
        kind: TradeAlertKind,
        spot: Double?,
        text: String,
        persist: Bool
    ) {
        ensureDay(day, loadFromDisk: persist)
        if kind == .stopHit || kind == .target {
            let dup = parsedEvents.contains { ev in
                guard let alert = ev as? TradeEvent.Alert else { return false }
                return alert.kind == kind && abs(alert.at - at) < 30_000
            }
            if dup { return }
        }
        let line = TradesBridge.shared.alertEventLine(at: at, kind: kind, spot: spot.kotlin, text: text)
        appendEvent(day: day, line: line, persist: persist)
    }

    func recordExit(
        day: String,
        at: Int64,
        spot: Double?,
        reason: String = "USER",
        persist: Bool
    ) {
        ensureDay(day, loadFromDisk: persist)
        let line = TradesBridge.shared.exitEventLine(at: at, spot: spot.kotlin, reason: reason)
        appendEvent(day: day, line: line, persist: persist)
    }

    private func ensureDay(_ day: String, loadFromDisk: Bool) {
        if eventsDay != day {
            loadDay(day: day, fromDisk: loadFromDisk)
        }
    }

    private func appendEvent(day: String, line: String, persist: Bool) {
        guard let ev = TradesBridge.shared.parseEvent(line: line) else { return }
        eventLines.append(line)
        parsedEvents.append(ev)
        if persist {
            store.append(day: day, eventLine: line)
            historyVersion += 1
        }
    }

    func refresh(
        day: String,
        ticks: [Tick],
        bars: [Bar],
        ticket: TradeTicket?,
        now: Int64,
        practice: Bool
    ) {
        if eventsDay != day && !practice {
            loadDay(day: day, fromDisk: true)
        }

        let dayTicks: [Tick]
        if !ticks.isEmpty || practice {
            dayTicks = ticks
        } else if !eventLines.isEmpty {
            dayTicks = tickStore.read(day: day)
        } else {
            dayTicks = []
        }

        let records: [TradeRecordDTO]
        if eventLines.isEmpty {
            records = []
        } else {
            let eventsJsonl = eventLines.joined(separator: "\n")
            let ticksJsonl = jsonl(for: dayTicks, day: day)
            records = store.records(day: day, eventsJsonl: eventsJsonl, ticksJsonl: ticksJsonl, now: now)
        }

        let openTrade = records.last(where: { $0.isOpen })
        let closedToday = records.filter { !$0.isOpen }.sorted { $0.enteredAt > $1.enteredAt }
        let lastSpot = ticks.last?.spot ?? dayTicks.last?.spot

        var guardState: String?
        var guardMessage: String?
        if let watched = ManualBridge.shared.watched(ticket: ticket) {
            let g = ManualBridge.shared.stopGuardOnBars(watched: watched, bars: bars, spot: lastSpot.kotlin, now: now)
            guardState = g.state
            guardMessage = g.message
        }

        ui = TradesUi(
            day: day,
            todayRecords: records,
            openTrade: openTrade,
            closedToday: closedToday,
            stopGuardState: guardState,
            stopGuardMessage: guardMessage,
            currentSpot: lastSpot,
            practice: practice,
            now: now,
            historyVersion: historyVersion
        )
    }

    func history(excludeDay: String?) -> [TradeRecordDTO] {
        store.history(excludeDay: excludeDay)
    }

    private func jsonl(for ticks: [Tick], day: String) -> String {
        guard !ticks.isEmpty else {
            clearTickCache()
            return ""
        }
        let lastT = ticks.last!.t
        if tickCacheDay == day && tickCacheCount == ticks.count && tickCacheLastT == lastT {
            return tickCacheJsonl
        }
        if tickCacheDay == day && ticks.count > tickCacheCount && tickCacheCount > 0 && ticks[tickCacheCount - 1].t == tickCacheLastT {
            let suffix = ticks[tickCacheCount...].map { AppBridge.shared.tickLine(t: $0) }.joined(separator: "\n")
            tickCacheJsonl += "\n" + suffix
            tickCacheCount = ticks.count
            tickCacheLastT = lastT
            return tickCacheJsonl
        }
        let built = ticks.map { AppBridge.shared.tickLine(t: $0) }.joined(separator: "\n")
        tickCacheDay = day
        tickCacheCount = ticks.count
        tickCacheLastT = lastT
        tickCacheJsonl = built
        return built
    }
}
