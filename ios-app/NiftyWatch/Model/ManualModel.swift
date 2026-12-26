import Foundation
import Combine
import NiftyEngine

/// What the Manual screen draws (Android WatchRepository.ManualUi). `practice` = a replayed day.
struct ManualUi {
    var snapshot: ManualSnapshot?
    var onTrack: OnTrack?
    var watched: WatchedTrade?
    var guardState: StopGuardState?
    var lock: DayLock?
    var tradesToday = 0
    var day = ""
    var dayTicks: [Tick] = []
    var practice = false
}

/// One saved journal trade (Android JournalSave: what saveJournalTrade needs).
struct JournalSave {
    let trip: RoundTrip
    let ex: Excursion
    let charges: Double?
    let stop: Double?
    let feelings: Feelings
    let setupType: String?
    let setup: String?
    let confirmed: Bool?
    let exitDriver: String?
    let exitNote: String?
    let rules: [RuleCheck]
    let lesson: String?
    let row: String
}

/**
 * THE MANUAL PIPELINE — the iPhone twin of Android WatchRepository.maybeRefreshManual / logManualTicket /
 * saveJournalTrade. It observes WatchModel's publishes (without touching WatchModel) and computes the
 * Manual snapshot through the shared Kotlin ManualEngine off the main thread, at most every 2 s and only
 * when the ticks, the trade or the minute changed.
 */
@MainActor
final class ManualModel: ObservableObject {
    static let shared = ManualModel()

    @Published private(set) var ui = ManualUi()

    private let watch = WatchModel.shared
    private var sub: AnyCancellable?
    private var key: String?
    private var realAt: Int64 = 0
    private var busy = false
    private var macJournal: String?
    private var macJournalAt: Int64 = 0
    /// Dedups the stop-guard transitions of the open trade; its flags pre-fill the journal draft.
    private let tradeAlerts = TradeWatchAlerts(initialSent: [], initialTradeKey: nil)

    /// The IST day the stop was hit (live only): the day lock closes the rest of that day.
    private var stopHitDay: String? {
        get { UserDefaults.standard.string(forKey: "manualStopHitDay") }
        set { UserDefaults.standard.set(newValue, forKey: "manualStopHitDay") }
    }

    func start() {
        guard sub == nil else { return }
        sub = watch.$ui.sink { [weak self] u in self?.onPublish(u) }
    }

    private func onPublish(_ u: WatchUi) {
        evaluateTradeWatch(u)
        maybeRefresh(u)
    }

    /// Android evaluateTradeWatch: the guard on the open trade; STOP_HIT (live) locks the rest of the day.
    /// (Notifications for these states belong to the live layer; here they only drive the lock and the draft.)
    private func evaluateTradeWatch(_ u: WatchUi) {
        let w = watch.watcher
        guard let watched = ManualBridge.shared.watched(ticket: w.ticket) else { return }
        let spot = (w.ticks as! [Tick]).last?.spot
        let g = ManualBridge.shared.stopGuardOnBars(watched: watched, bars: w.bars as! [Bar], spot: spot.kotlin, now: u.now)
        let emitted = tradeAlerts.evaluate(watched: watched, guard: g, spot: spot.kotlin)
        if !u.isReplay, emitted.contains(where: { $0.state == .stopHit }) {
            stopHitDay = Fmt.date(u.now)
            key = nil
        }
    }

    private func maybeRefresh(_ u: WatchUi, force: Bool = false) {
        let w = watch.watcher
        let source = w.ticks as! [Tick]
        // no session (replay stopped, market closed): clear at once, so no stale map lingers past the throttle
        if source.isEmpty { key = nil; if ui.snapshot != nil { ui = ManualUi() }; return }
        let t = w.ticket
        let now = u.now
        let k = "\(source.count)|\(t.map { String($0.loggedAt) } ?? "nil")|\(t.map { String($0.closed) } ?? "nil")|\(now / 60_000)"
        let real = Clock.nowMs()
        if busy || (!force && (k == key || real - realAt < 2_000)) { return }
        key = k; realAt = real; busy = true

        let ticks: [Tick] = source.map { $0 }
        let practice = u.isReplay
        let hasTicket = t != nil
        let watched = ManualBridge.shared.watched(ticket: t)
        let fetchMac = !practice && SyncClient.shared.configured && real - macJournalAt > 10 * 60_000
        if fetchMac { macJournalAt = real }
        let mac = macJournal
        let hitDay = stopHitDay

        Task { [weak self] in
            let r = await Task.detached(priority: .userInitiated) { () -> Computed in
                let day = Fmt.date(now)
                let guardState = ManualBridge.shared.stopGuard(watched: watched, ticks: ticks, now: now)
                let stopHit = guardState.state == "STOP_HIT" && !practice
                let macBody = fetchMac ? ReportsBridge.shared.body(raw: (try? await SyncClient.shared.reportJSON("journal")) ?? nil) : mac
                let record: [RecordTrade] = practice ? [] : ManualStore.shared.mergedRecord(macReportBody: macBody)
                let lock = ManualBridge.shared.dayLock(day: day, record: record, stopHitToday: stopHit || hitDay == day)
                let rows = practice ? 0 : ManualStore.shared.ticketsToday(now: now)
                let tradesToday = Int(ManualBridge.shared.tradesToday(practice: practice, hasTicket: hasTicket, ticketRowsToday: Int32(rows)))
                let snap = ManualBridge.shared.snapshot(ticks: ticks, now: now, tradesToday: Int32(tradesToday), watched: watched, guard: guardState, lock: lock)
                let ui = ManualUi(snapshot: snap, onTrack: ManualBridge.shared.onTrack(record: record), watched: watched, guardState: guardState, lock: lock,
                                  tradesToday: tradesToday, day: day, dayTicks: ticks, practice: practice)
                return Computed(ui: ui, stopHit: stopHit, macBody: macBody)
            }.value
            guard let self else { return }
            self.busy = false
            if r.stopHit { self.stopHitDay = r.ui.day }
            if fetchMac { self.macJournal = r.macBody }
            // the session ended while computing: keep it cleared
            self.ui = (self.watch.watcher.ticks as! [Tick]).isEmpty ? ManualUi() : r.ui
        }
    }

    private struct Computed: @unchecked Sendable {
        let ui: ManualUi
        let stopHit: Bool
        let macBody: String?
    }

    // MARK: - Actions

    /**
     * "Log ticket": the TICKET row (the Mac's Manual tab fields) in today's journal and the trade on the
     * watcher (stop/target/time-exit alarms). In replay it is practice: nothing is written to the journal.
     */
    func logTicket(input: TicketInput, check: TicketResult, gate: GateResult, reason: String?, context: ContextResult?) {
        if !watch.ui.isReplay {
            let now = Clock.nowMs()
            let line = ManualBridge.shared.ticketRow(input: input, check: check, gate: gate, reason: reason, context: context, spot: watch.ui.spot.kotlin, now: now)
            ManualStore.shared.append(day: Fmt.date(now), line: line)
        }
        watch.logTrade(side: input.side, entry: input.entry, stop: input.stop.value, target: input.target.value)
    }

    /**
     * The journal form's Save: a TRADE row per trade in the phone's journal (the Mac's manual.jsonl TRADE shape),
     * JOURNAL_TRADE to the Mac when sync is on (SyncPost), closes an open ticket and refreshes "On track?".
     */
    func saveJournal(day: String, trades: [JournalSave]) {
        for j in trades {
            let data = ManualBridge.shared.journalTradeData(
                trip: j.trip, ex: j.ex, charges: j.charges.kotlin, stop: j.stop.kotlin, feelings: j.feelings,
                setupType: j.setupType, setup: j.setup, confirmed: j.confirmed.map { KotlinBoolean(value: $0) },
                exitDriver: j.exitDriver, exitNote: j.exitNote, rules: j.rules, lesson: j.lesson, row: j.row)
            ManualStore.shared.append(day: day, line: ManualBridge.shared.tradeRow(dataJson: data, now: Clock.nowMs()))
            SyncPost.journalTrade(dataJSON: data)
        }
        if let t = watch.watcher.ticket, !t.closed { watch.closeTrade() }
        key = nil
        maybeRefresh(watch.ui, force: true)
    }

    /// Today's GO draft for the journal, when today's GO was entered (Android currentJournalDraft, in-memory part).
    func journalDraft(day: String) -> JournalDraft? {
        let w = watch.watcher
        return ManualBridge.shared.journalDraft(day: day, go: w.firstGo, ticket: w.ticket, shadow: w.shadow,
                                                stopGuardFired: tradeAlerts.stopGuardFired, lastExitState: tradeAlerts.lastExitState)
    }
}
