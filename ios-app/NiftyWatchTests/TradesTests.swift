import XCTest
import NiftyEngine
@testable import NiftyWatch

/// Trades recording, JSONL persistence, `TradesBridge` record decoding on real 2026-12-24 ticks,
/// replay isolation, deduplication, and live `TIME_CHECK` trade-watch alert delivery.
final class TradesTests: XCTestCase {
    private var tmp: URL!
    private var tradesDir: URL!
    private var ticksDir: URL!
    private var defaultsSuiteName: String!
    private var defaults: UserDefaults!

    override func setUpWithError() throws {
        tmp = FileManager.default.temporaryDirectory.appendingPathComponent("nw-trades-tests-\(UUID().uuidString)", isDirectory: true)
        tradesDir = tmp.appendingPathComponent("trades", isDirectory: true)
        ticksDir = tmp.appendingPathComponent("ticks", isDirectory: true)
        defaultsSuiteName = "nw-trades-tests-\(UUID().uuidString)"
        defaults = UserDefaults(suiteName: defaultsSuiteName)!
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: tmp)
        if let name = defaultsSuiteName {
            defaults.removePersistentDomain(forName: name)
        }
    }

    private func istMs(_ day: String, _ hms: String) -> Int64 {
        let df = DateFormatter()
        df.locale = Locale(identifier: "en_US_POSIX")
        df.timeZone = TimeZone(identifier: "Asia/Kolkata")
        df.dateFormat = "yyyy-MM-dd HH:mm:ss"
        return Int64((df.date(from: "\(day) \(hms)")!.timeIntervalSince1970 * 1000.0).rounded())
    }

    private func load20261224Ticks() throws -> (ticks: [Tick], jsonl: String) {
        let ticks = try XCTUnwrap(WatchModel.loadReplayDay("2026-12-24"))
        let jsonl = ticks.map { AppBridge.shared.tickLine(t: $0) }.joined(separator: "\n")
        return (ticks, jsonl)
    }

    // MARK: - TradeStore & TradesBridge decoding (2026-12-24 SHORT 25400)

    func testClosedShortRecordDecodedFromTradesBridgeOn20261224() throws {
        let day = "2026-12-24"
        let (_, ticksJsonl) = try load20261224Ticks()
        let goBarAt = istMs(day, "09:56:00")
        let confirmedAt = goBarAt + 60_000
        let validUntil = confirmedAt + Plan.shared.GO_VALID_MS
        let enteredAt = istMs(day, "09:57:30")
        let targetAt = istMs(day, "10:14:30")
        let exitAt = istMs(day, "10:15:00")

        let b = TradesBridge.shared
        let store = TradeStore(baseDir: tradesDir, tickStore: TickStore(baseDir: ticksDir))
        store.append(day: day, eventLine: b.goEventLine(
            at: confirmedAt, barAt: goBarAt, side: .short_, wall: 25400.0,
            entry: 25390.6, stop: 25405.0, target: 25360.6, validUntil: validUntil
        ))
        store.append(day: day, eventLine: b.enteredEventLine(
            at: enteredAt, side: .short_, entry: 25390.6.kotlin, stop: 25405.0.kotlin,
            target: 25360.6.kotlin, goBarAt: goBarAt.kotlin, onPlan: true
        ))
        store.append(day: day, eventLine: b.alertEventLine(
            at: targetAt, kind: .target, spot: 25360.0.kotlin, text: "TARGET reached"
        ))
        store.append(day: day, eventLine: b.exitEventLine(
            at: exitAt, spot: 25360.0.kotlin, reason: "USER"
        ))

        // Survives creating a fresh store instance (relaunch)
        let reloadedStore = TradeStore(baseDir: tradesDir, tickStore: TickStore(baseDir: ticksDir))
        XCTAssertEqual(reloadedStore.days(), [day])

        let records = reloadedStore.records(day: day, ticksJsonl: ticksJsonl, now: exitAt)
        XCTAssertEqual(records.count, 1)
        let r = records[0]
        XCTAssertEqual(r.day, day)
        XCTAssertEqual(r.side, "SHORT")
        XCTAssertFalse(r.isLong)
        XCTAssertFalse(r.isOpen)
        XCTAssertEqual(r.result, "TARGET")
        XCTAssertEqual(r.pts ?? -999, 30.6, accuracy: 0.01)
        XCTAssertNil(r.livePts)
        XCTAssertEqual(r.heldMin, 17)
        XCTAssertNotNil(r.mfe)
        XCTAssertGreaterThanOrEqual(r.mfe ?? -999, 30.6)
        XCTAssertNotNil(r.mae)
        XCTAssertLessThanOrEqual(r.mae ?? 999, 0.0)
        XCTAssertEqual(r.followedPlan.inWindow, true)
        XCTAssertEqual(r.followedPlan.stopKept, true)
        XCTAssertTrue(r.followedPlan.oneTradeADay)
        XCTAssertTrue(r.followedPlan.allKept)
        XCTAssertEqual(r.timeline.map(\.kind), ["GO", "ENTERED", "ALERT", "EXIT"])
        XCTAssertEqual(r.timeline[2].alertKind, "TARGET")
    }

    func testOpenShortRecordAndHistoryNewestFirst() throws {
        let day = "2026-12-24"
        let (ticks, _) = try load20261224Ticks()
        let tickStore = TickStore(baseDir: ticksDir)
        for tk in ticks { tickStore.append(tk) }

        let goBarAt = istMs(day, "09:56:00")
        let confirmedAt = goBarAt + 60_000
        let enteredAt = istMs(day, "09:57:30")
        let openNow = istMs(day, "10:03:30")

        let b = TradesBridge.shared
        let store = TradeStore(baseDir: tradesDir, tickStore: tickStore)
        store.append(day: day, eventLine: b.goEventLine(
            at: confirmedAt, barAt: goBarAt, side: .short_, wall: 25400.0,
            entry: 25390.6, stop: 25405.0, target: 25360.6, validUntil: confirmedAt + Plan.shared.GO_VALID_MS
        ))
        store.append(day: day, eventLine: b.enteredEventLine(
            at: enteredAt, side: .short_, entry: 25390.6.kotlin, stop: 25405.0.kotlin,
            target: 25360.6.kotlin, goBarAt: goBarAt.kotlin, onPlan: true
        ))

        let openRecords = store.records(day: day, now: openNow)
        XCTAssertEqual(openRecords.count, 1)
        let open = openRecords[0]
        XCTAssertTrue(open.isOpen)
        XCTAssertEqual(open.result, "OPEN")
        XCTAssertEqual(open.heldMin, 6)
        XCTAssertNil(open.pts)
        XCTAssertNotNil(open.livePts)

        // Add an older day to verify history ordering and excludeDay
        let olderDay = "2026-12-22"
        store.append(day: olderDay, eventLine: b.enteredEventLine(
            at: istMs(olderDay, "10:00:00"), side: .long_, entry: 25000.0.kotlin, stop: 24980.0.kotlin,
            target: 25030.0.kotlin, goBarAt: nil, onPlan: false
        ))
        store.append(day: olderDay, eventLine: b.exitEventLine(
            at: istMs(olderDay, "10:12:00"), spot: 25015.0.kotlin, reason: "USER"
        ))
        let midDay = "2026-12-23"
        store.append(day: midDay, eventLine: b.enteredEventLine(
            at: istMs(midDay, "09:45:00"), side: .short_, entry: 25200.0.kotlin, stop: 25220.0.kotlin,
            target: 25170.0.kotlin, goBarAt: nil, onPlan: false
        ))
        store.append(day: midDay, eventLine: b.exitEventLine(
            at: istMs(midDay, "09:52:00"), spot: 25220.0.kotlin, reason: "STOP"
        ))

        XCTAssertEqual(store.days(), ["2026-12-24", "2026-12-23", "2026-12-22"])
        let hist = store.history(excludeDay: day, now: openNow)
        XCTAssertEqual(hist.map(\.day), ["2026-12-23", "2026-12-22"])
        XCTAssertEqual(hist[0].result, "STOP")
        XCTAssertEqual(hist[1].pts ?? -999, 15.0, accuracy: 0.01)
    }

    // MARK: - TradeRecorder persistence, replay isolation, deduplication

    @MainActor
    func testTradeRecorderReplayNeverWritesToDiskAndLiveDeduplicates() throws {
        let day = "2026-12-24"
        let tickStore = TickStore(baseDir: ticksDir)
        let store = TradeStore(baseDir: tradesDir, tickStore: tickStore)
        let recorder = TradeRecorder(store: store, tickStore: tickStore)

        let goBarAt = istMs(day, "09:56:00")
        let confirmedAt = goBarAt + 60_000
        let enteredAt = istMs(day, "09:57:30")

        // Replay mode: in memory only
        recorder.resetForReplay(day: day)
        recorder.recordGo(day: day, at: confirmedAt, barAt: goBarAt, side: .short_, wall: 25400.0,
                          entry: 25390.6, stop: 25405.0, target: 25360.6,
                          validUntil: confirmedAt + Plan.shared.GO_VALID_MS, persist: false)
        recorder.recordEntered(day: day, at: enteredAt, side: .short_, entry: 25390.6, stop: 25405.0,
                               target: 25360.6, goBarAt: goBarAt, onPlan: true, persist: false)
        recorder.refresh(day: day, ticks: [], bars: [], ticket: nil, now: enteredAt + 120_000, practice: true)
        XCTAssertEqual(recorder.ui.todayRecords.count, 1)
        XCTAssertTrue(recorder.ui.practice)
        XCTAssertEqual(store.days(), [], "Replay must never write trades/<day>.jsonl")

        // Live mode: persists and deduplicates
        recorder.resetToLiveDay(day: day)
        recorder.recordGo(day: day, at: confirmedAt, barAt: goBarAt, side: .short_, wall: 25400.0,
                          entry: 25390.6, stop: 25405.0, target: 25360.6,
                          validUntil: confirmedAt + Plan.shared.GO_VALID_MS, persist: true)
        // Duplicate GO with same barAt ignored
        recorder.recordGo(day: day, at: confirmedAt + 5_000, barAt: goBarAt, side: .short_, wall: 25400.0,
                          entry: 25390.6, stop: 25405.0, target: 25360.6,
                          validUntil: confirmedAt + Plan.shared.GO_VALID_MS, persist: true)
        recorder.recordEntered(day: day, at: enteredAt, side: .short_, entry: 25390.6, stop: 25405.0,
                               target: 25360.6, goBarAt: goBarAt, onPlan: true, persist: true)
        // Duplicate ENTERED with same at+side ignored
        recorder.recordEntered(day: day, at: enteredAt, side: .short_, entry: 25390.6, stop: 25405.0,
                               target: 25360.6, goBarAt: goBarAt, onPlan: true, persist: true)
        recorder.recordAlert(day: day, at: enteredAt + 60_000, kind: .stopHit, spot: 25406.0, text: "STOP HIT", persist: true)
        // Duplicate STOP_HIT within 30s ignored
        recorder.recordAlert(day: day, at: enteredAt + 75_000, kind: .stopHit, spot: 25407.0, text: "STOP HIT", persist: true)
        // STOP_HIT after >30s allowed
        recorder.recordAlert(day: day, at: enteredAt + 100_000, kind: .stopHit, spot: 25408.0, text: "STOP HIT", persist: true)

        let rawLines = store.readJSONL(day: day).split(separator: "\n", omittingEmptySubsequences: true)
        XCTAssertEqual(rawLines.count, 4, "Expected GO + ENTERED + 2 ALERTs after dedup")

        // Fresh recorder reloads persisted day (relaunch survival)
        let afterRelaunch = TradeRecorder(store: store, tickStore: tickStore)
        afterRelaunch.resetToLiveDay(day: day)
        afterRelaunch.refresh(day: day, ticks: [], bars: [], ticket: nil, now: enteredAt + 120_000, practice: false)
        XCTAssertEqual(afterRelaunch.ui.todayRecords.count, 1)
        XCTAssertEqual(afterRelaunch.ui.openTrade?.side, "SHORT")
    }

    // MARK: - WatchModel notification action + TIME_CHECK alert verification

    @MainActor
    func testEnterGoFromNotificationPersistsGoAndEnteredOnColdStart() throws {
        let dayStore = DayStateStore(defaults: defaults)
        let tickStore = TickStore(baseDir: ticksDir)
        let tradeStore = TradeStore(baseDir: tradesDir, tickStore: tickStore)
        let recorder = TradeRecorder(store: tradeStore, tickStore: tickStore)
        let model = WatchModel(dayStore: dayStore, tickStore: tickStore, trades: recorder)

        let now = Clock.nowMs()
        let today = Fmt.date(now)
        let barAt = now - 90_000
        let confirmedAt = barAt + 60_000

        model.enterGoFromNotification(
            side: .short_, entry: 25390.6, stop: 25405.0, target: 25360.6,
            wall: 25400.0, barAt: barAt, confirmedAt: confirmedAt
        )

        let records = tradeStore.records(day: today, now: now)
        XCTAssertEqual(records.count, 1)
        XCTAssertEqual(records[0].side, "SHORT")
        XCTAssertTrue(records[0].isOpen)
        XCTAssertEqual(records[0].timeline.map(\.kind), ["GO", "ENTERED"])
    }

    @MainActor
    func testTimeCheckTradeWatchAlertFiresOnlyForTimeCheck() throws {
        let dayStore = DayStateStore(defaults: defaults)
        let tickStore = TickStore(baseDir: ticksDir)
        let tradeStore = TradeStore(baseDir: tradesDir, tickStore: tickStore)
        let recorder = TradeRecorder(store: tradeStore, tickStore: tickStore)
        let model = WatchModel(dayStore: dayStore, tickStore: tickStore, trades: recorder)

        var emittedStates: [TradeAlertState] = []
        model.onTradeWatchAlert = { ev, isReplay in
            XCTAssertFalse(isReplay)
            emittedStates.append(ev.state)
        }

        // Use a real NSE trading day (Thursday 2026-12-24) so Watcher.onTick accepts ticks
        // regardless of the day the test suite runs.
        let day = "2026-12-24"
        let entryTime = istMs(day, "09:57:30")
        let t1 = istMs(day, "10:13:40") // 16+ min in
        let tick = Tick(t: t1, spot: 25402.0, oiLadder: nil, open: 25400.0.kotlin, adv: nil, dec: nil)
        let ticket = TradeTicket(
            loggedAt: entryTime,
            side: .long_,
            entry: 25400.0.kotlin,
            stop: 25380.0.kotlin,
            target: 25430.0.kotlin,
            closed: false,
            targetHit: false,
            trail: nil,
            timeExitSent: false
        )
        model.watcher.restore(saved: [tick], now: t1 + 3_000, savedTicket: ticket, alertsAlreadySent: [])
        model.trades.resetToLiveDay(day: day)

        // Only +2 pts after 16 min => stopGuard returns TIME_CHECK
        model.evaluateTradeWatch(now: t1 + 3_000, isReplay: false)
        XCTAssertEqual(emittedStates, [.timeCheck])

        // Second evaluation must not duplicate TIME_CHECK
        model.evaluateTradeWatch(now: t1 + 33_000, isReplay: false)
        XCTAssertEqual(emittedStates, [.timeCheck])

        // STOP_TOUCHED, STOP_HIT, and TARGET must NOT call onTradeWatchAlert (engine already rings them)
        // Use watcher.restore to inject ticks without firing onAlert while ui.mode is .idle.
        let stopTick = Tick(t: t1 + 60_000, spot: 25379.0, oiLadder: nil, open: 25400.0.kotlin, adv: nil, dec: nil)
        model.watcher.restore(saved: [tick, stopTick], now: t1 + 63_000, savedTicket: ticket, alertsAlreadySent: [])
        model.evaluateTradeWatch(now: t1 + 63_000, isReplay: false)
        XCTAssertEqual(emittedStates, [.timeCheck])

        let hardStopTick = Tick(t: t1 + 90_000, spot: 25370.0, oiLadder: nil, open: 25400.0.kotlin, adv: nil, dec: nil)
        model.watcher.restore(saved: [tick, stopTick, hardStopTick], now: t1 + 93_000, savedTicket: ticket, alertsAlreadySent: [])
        model.evaluateTradeWatch(now: t1 + 93_000, isReplay: false)
        XCTAssertEqual(emittedStates, [.timeCheck])

        let targetTick = Tick(t: t1 + 120_000, spot: 25432.0, oiLadder: nil, open: 25400.0.kotlin, adv: nil, dec: nil)
        model.watcher.restore(saved: [tick, stopTick, hardStopTick, targetTick], now: t1 + 123_000, savedTicket: ticket, alertsAlreadySent: [])
        model.evaluateTradeWatch(now: t1 + 123_000, isReplay: false)
        XCTAssertEqual(emittedStates, [.timeCheck])

        // Verify AlertRouter ignores non-timeCheck states
        let router = AlertRouter()
        router.dismissBanner()
        router.routeTradeWatchAlert(
            TradeAlertEvent(state: .stopHit, title: "STOP HIT", body: "exit", fullScreenAlarm: true),
            practice: true
        )
        XCTAssertNil(router.banner)
        router.routeTradeWatchAlert(
            TradeAlertEvent(state: .timeCheck, title: "TIME CHECK", body: "review", fullScreenAlarm: false),
            practice: true
        )
        XCTAssertEqual(router.banner?.title, "TIME CHECK")

        // All trade-watch transitions were recorded to trades/2026-12-24.jsonl
        let savedEvents = TradesBridge.shared.parseEvents(eventsJsonl: tradeStore.readJSONL(day: day))
        let alertKinds = savedEvents.compactMap { ($0 as? TradeEvent.Alert)?.kind.name }
        XCTAssertTrue(alertKinds.contains("TIME_CHECK"))
        XCTAssertTrue(alertKinds.contains("STOP_TOUCHED"))
        XCTAssertTrue(alertKinds.contains("STOP_HIT"))
        XCTAssertTrue(alertKinds.contains("TARGET"))
    }

    // MARK: - Navigation placement

    func testTradesDestinationOrderInTradeGroup() {
        let tradeGroup = Dest.allCases.filter { $0.group == .trade }
        guard let agentIdx = tradeGroup.firstIndex(of: .agent),
              let tradesIdx = tradeGroup.firstIndex(of: .trades) else {
            return XCTFail("Expected .agent and .trades in TRADE group")
        }
        XCTAssertEqual(tradesIdx, agentIdx + 1)
        XCTAssertEqual(Dest.trades.label, "Trades")
        XCTAssertTrue(Dest.trades.inMenu)
    }
}
