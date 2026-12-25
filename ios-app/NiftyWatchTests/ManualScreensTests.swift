import XCTest
import NiftyEngine
@testable import NiftyWatch

/// The Manual / Journal / Agent / Paper twin / web screens' Swift layer: file stores, report fetching, hooks.
final class ManualScreensTests: XCTestCase {
    private var tmp: URL!

    override func setUpWithError() throws {
        tmp = FileManager.default.temporaryDirectory.appendingPathComponent("nw-tests-\(UUID().uuidString)", isDirectory: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: tmp)
        SyncPost.send = nil
        SyncPost.isConfigured = { SyncClient.shared.configured }
    }

    // MARK: ManualStore

    func testTicketRowsTodayAndRecordMergeWithTheMac() throws {
        let store = ManualStore(dir: tmp.appendingPathComponent("journal"))
        let ticks = try XCTUnwrap(WatchModel.loadReplayDay("2026-12-24"))
        let now = ticks.first { $0.t >= ticks[0].t + 90 * 60_000 }!.t
        let b = ManualBridge.shared
        let s = try XCTUnwrap(b.snapshot(ticks: ticks, now: now, tradesToday: 0, watched: nil,
                                         guard: b.stopGuard(watched: nil, ticks: ticks, now: now), lock: nil))
        let entry = s.spot
        let input = b.ticketInput(s: s, side: .short_, product: .mis, entry: entry, stop: KotlinDouble(value: entry + 20),
                                  target: KotlinDouble(value: entry - 40), qty: nil, premiumPerPoint: KotlinDouble(value: 0.5),
                                  premium: nil, tradesToday: 0)
        let check = try XCTUnwrap(b.checkTicket(input: input))
        let gate = try XCTUnwrap(b.entryGate(s: s, side: .short_, entry: entry, stop: KotlinDouble(value: entry + 20),
                                             target: KotlinDouble(value: entry - 40), dayTicks: ticks))
        let row = b.ticketRow(input: input, check: check, gate: gate, reason: nil, context: s.short_.context, spot: KotlinDouble(value: s.spot), now: now)

        XCTAssertEqual(store.ticketsToday(now: now), 0)
        store.append(day: "2026-12-24", line: row)
        store.append(day: "2026-12-24", line: row)
        XCTAssertEqual(store.ticketsToday(now: now), 2)
        XCTAssertEqual(store.text(day: "2026-12-24").split(separator: "\n").count, 2)

        let trade = #"{"event":"TRADE","view":"LONG","entryTime":"10:05:12","gross":500,"charges":85,"rules":[]}"#
        store.append(day: "2026-12-23", line: trade)
        XCTAssertEqual(store.phoneRecord().count, 1)
        XCTAssertEqual(store.phoneRecord()[0].net?.doubleValue, 415)
        let mac = #"[{"date":"2026-12-23","entryTime":"10:05","side":"LONG","net":999,"gross":1100,"rulesKept":3,"rulesBroken":0,"brokenRules":[]}]"#
        let merged = store.mergedRecord(macReportBody: mac)
        XCTAssertEqual(merged.count, 1)
        XCTAssertEqual(merged[0].net?.doubleValue, 999)   // the Mac's copy wins
    }

    func testJournalPasteBecomesRoundTripsAndATradeRow() throws {
        let paste = "09:42:07    SELL    NIFTY 1st w DEC 25750 CE NFO    NRML    65 / 65    236.15    COMPLETE\n" +
            "09:31:55    BUY    NIFTY 1st w DEC 25750 CE NFO    NRML    65 / 65    216.65     COMPLETE"
        let trips = journalTrips(paste)
        XCTAssertEqual(trips.count, 1)
        XCTAssertEqual(trips[0].view?.name, "LONG")
        XCTAssertEqual(trips[0].gross, 1267.5, accuracy: 1e-9)
        XCTAssertTrue(journalTrips("  \n ").isEmpty)
        XCTAssertTrue(journalTrips("not a Kite line").isEmpty)

        let ticks = try XCTUnwrap(WatchModel.loadReplayDay("2026-12-24"))
        let ex = ManualEngine.shared.measureExcursion(trip: trips[0], day: "2026-12-24", ticks: ticks)
        let data = ManualBridge.shared.journalTradeData(trip: trips[0], ex: ex, charges: KotlinDouble(value: 81.23), stop: nil,
                                                       feelings: Feelings(before: 2, worst: 4, after: 2, words: "calm"), setupType: "FADE",
                                                       setup: "", confirmed: KotlinBoolean(value: true), exitDriver: "PLAN",
                                                       exitNote: "", rules: [], lesson: "wait", row: "row")
        let store = ManualStore(dir: tmp.appendingPathComponent("journal"))
        store.append(day: "2026-12-24", line: ManualBridge.shared.tradeRow(dataJson: data, now: 1_798_090_000_000))
        let rec = store.phoneRecord()
        XCTAssertEqual(rec.count, 1)
        XCTAssertEqual(rec[0].side?.name, "LONG")
        XCTAssertEqual(rec[0].exitDriver, "PLAN")
    }

    // MARK: SyncPost hook

    func testJournalTradeIsPostedOnlyWhenSyncIsConfigured() {
        var sent: [String] = []
        SyncPost.send = { sent.append($0) }
        SyncPost.isConfigured = { false }
        SyncPost.journalTrade(dataJSON: #"{"a":1}"#)
        XCTAssertTrue(sent.isEmpty)
        SyncPost.isConfigured = { true }
        SyncPost.journalTrade(dataJSON: #"{"a":2}"#)
        XCTAssertEqual(sent, [#"{"a":2}"#])
    }

    // MARK: PaperTwinStore

    func testPaperTwinStoreRoundTripNewestFirst() throws {
        let store = PaperTwinStore(dir: tmp.appendingPathComponent("paper"))
        XCTAssertNil(store.load(day: "2026-12-24"))
        store.save(PaperSession(day: "2026-12-23", go: nil, result: nil, pts: nil, you: .none, source: "phone"))
        store.save(PaperSession(day: "2026-12-24", go: nil, result: nil, pts: nil, you: .skipped, source: "phone"))
        let back = try XCTUnwrap(store.load(day: "2026-12-24"))
        XCTAssertEqual(back.you, .skipped)
        XCTAssertEqual(store.loadAll().map(\.day), ["2026-12-24", "2026-12-23"])
    }

    // MARK: AgentReportStore

    private func envelope(_ name: String, day: String, body: String) -> String {
        let b = String(data: try! JSONSerialization.data(withJSONObject: [body], options: [.fragmentsAllowed]), encoding: .utf8)!
        return #"{"name":"\#(name)","day":"\#(day)","at":1798083900000,"contentType":"application/json","body":\#(b.dropFirst().dropLast())}"#
    }

    @MainActor
    func testAgentReportsThrottleAndParse() async throws {
        let today = Fmt.date(Clock.nowMs())
        let brief = #"{"day":"\#(today)","at":1798083900000,"lines":["Floor 25,300"],"facts":{},"worded":"fallback"}"#
        let calls = Counter()
        var now: Int64 = 1_000_000_000
        let nowBox = Box(now)
        let env = envelope("brief", day: today, body: brief)
        let store = AgentReportStore(cache: .init(dir: tmp.appendingPathComponent("agent"), defaults: UserDefaults(suiteName: "nw-tests-\(UUID().uuidString)")!),
                                     fetch: { name in calls.add(name); return name == "brief" ? env : nil },
                                     configured: { true }, realNow: { nowBox.value })
        XCTAssertEqual(store.reports.brief.status, .missing)

        await store.refreshAgentReports()
        XCTAssertEqual(calls.names.sorted(), ["brief", "go", "health", "review"])
        XCTAssertEqual(store.reports.brief.status, .ok)
        XCTAssertEqual(store.reports.brief.data?.worded, "fallback")
        XCTAssertEqual(store.reports.go.status, .missing)
        XCTAssertEqual(store.cooldownRemainingMs("brief"), AgentReportStore.throttleMs)

        now += 60_000; nowBox.value = now
        await store.refreshAgentReports()                        // inside the 2-minute throttle: no fetch
        XCTAssertEqual(calls.names.count, 4)
        XCTAssertEqual(store.cooldownRemainingMs("brief"), 60_000)
        await store.refresh(["go"], force: true)                 // the after-GO poll ignores the throttle
        XCTAssertEqual(calls.names.count, 5)

        now += 61_000; nowBox.value = now
        await store.refreshAgentReports()                        // brief/review/health are due; go (forced at +60 s) is not
        XCTAssertEqual(calls.names.count, 8)
        XCTAssertEqual(calls.names.suffix(3).sorted(), ["brief", "health", "review"])
    }

    @MainActor
    func testAgentReportsNotConfiguredNeverFetches() async {
        let calls = Counter()
        let store = AgentReportStore(cache: .init(dir: tmp.appendingPathComponent("agent"), defaults: UserDefaults(suiteName: "nw-tests-\(UUID().uuidString)")!),
                                     fetch: { calls.add($0); return nil }, configured: { false }, realNow: { 0 })
        await store.refreshAgentReports()
        await store.refreshPaperReport()
        XCTAssertTrue(calls.names.isEmpty)
        XCTAssertFalse(store.syncConfigured)
        XCTAssertEqual(store.reports.paper.status, .missing)
    }

    // MARK: Web screens

    func testWebUrlsAndDestinations() {
        XCTAssertEqual(WebBase.url(base: "https://fyers-nifty50-live.vercel.app/", view: "cockpit")?.absoluteString,
                       "https://fyers-nifty50-live.vercel.app/?embed=1&view=cockpit")
        XCTAssertEqual(WebBase.url(base: "http://192.168.1.5:5173", view: "options")?.absoluteString,
                       "http://192.168.1.5:5173/?embed=1&view=options")
        XCTAssertNil(WebBase.url(base: "not a url", view: "cockpit"))
        XCTAssertNil(Dest.manual.webView)
        XCTAssertNotNil(Dest.cockpit.webView)
        XCTAssertTrue(Dest.autoTrade.needsMac)
        XCTAssertFalse(Dest.cockpit.needsMac)
        XCTAssertTrue(Dest.journal.inMenu) // in the menu, as on Android
        XCTAssertEqual(Dest.webSettings.label, "Web settings")
    }
}

private final class Counter: @unchecked Sendable {
    private let lock = NSLock()
    private var _names: [String] = []
    var names: [String] { lock.lock(); defer { lock.unlock() }; return _names }
    func add(_ n: String) { lock.lock(); _names.append(n); lock.unlock() }
}

private final class Box: @unchecked Sendable {
    private let lock = NSLock()
    private var _v: Int64
    init(_ v: Int64) { _v = v }
    var value: Int64 {
        get { lock.lock(); defer { lock.unlock() }; return _v }
        set { lock.lock(); _v = newValue; lock.unlock() }
    }
}
