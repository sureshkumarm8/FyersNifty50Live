import XCTest
import NiftyEngine
@testable import NiftyWatch

final class SyncAndStateTests: XCTestCase {
    private let suiteName = "test.niftywatch.\(UUID().uuidString)"
    private var defaults: UserDefaults!

    override func setUp() {
        super.setUp()
        defaults = UserDefaults(suiteName: suiteName)!
    }

    override func tearDown() {
        defaults.removePersistentDomain(forName: suiteName)
        defaults = nil
        super.tearDown()
    }

    func testDayStateStoreRoundtripAndDayIsolation() {
        let store = DayStateStore(defaults: defaults)
        let day = "2026-12-24"

        store.saveSent(["live", "go-alert"], day: day)
        XCTAssertEqual(store.loadSent(day: day), ["live", "go-alert"])
        XCTAssertTrue(store.loadSent(day: "2026-12-25").isEmpty)

        let ticket = TradeTicket(loggedAt: 1_798_086_500_000, side: .short_, entry: 25390.6.kotlin, stop: 25405.0.kotlin, target: 25360.6.kotlin, closed: false, targetHit: false, trail: nil, timeExitSent: false)
        store.saveTicket(ticket, day: day)
        let restored = store.loadTicket(day: day)
        XCTAssertEqual(restored?.side.name, "SHORT")
        XCTAssertEqual(restored?.entry.value, 25390.6)
        XCTAssertNil(store.loadTicket(day: "2026-12-25"))

        store.saveGoSkip(barAt: 1_798_086_360_000, reason: "late", day: day)
        XCTAssertEqual(store.loadGoSkip(day: day), 1_798_086_360_000)
        XCTAssertNil(store.loadGoSkip(day: "2026-12-25"))

        store.saveStopHitDay(day)
        XCTAssertEqual(store.loadStopHitDay(day: day), day)
        XCTAssertNil(store.loadStopHitDay(day: "2026-12-25"))

        store.saveTradeAlerts(day: day, key: "k1", sent: ["TIME_CHECK"], lastExit: .timeCheck, guardFired: false)
        let ta = store.loadTradeAlerts(day: day)
        XCTAssertEqual(ta.key, "k1")
        XCTAssertEqual(ta.sent, ["TIME_CHECK"])
        XCTAssertEqual(ta.lastExit, .timeCheck)
    }

    @MainActor
    func testWatchModelSyncEventsAndRemoteApply() throws {
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("wm-ticks-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: tmp) }
        let model = WatchModel(dayStore: DayStateStore(defaults: defaults), tickStore: TickStore(baseDir: tmp))

        var posted: [(String, String)] = []
        model.syncEventPoster = { type, data in posted.append((type, data)) }

        model.beginLive(savedTicks: [], ticket: nil, alertsSent: [], goSkippedBarAt: nil)
        let barAt: Int64 = 1_798_086_360_000
        let now: Int64 = 1_798_086_425_000
        let goData = SyncBridge.shared.goDataJson(side: .short_, wall: 25400, entry: 25390.6, stop: 25405, target: 25360.6, barAt: barAt)
        let goEv = SyncBridge.shared.eventJson(type: "GO", dataJson: goData, at: now, device: "mac", deviceId: "mac-1")

        XCTAssertEqual(model.applyRemoteEvent(goEv, nowMs: now), "GO")
        XCTAssertEqual(model.ui.firstGo?.wall, 25400)

        // Remote GO must NOT be re-posted back as local GO
        XCTAssertNil(model.makeSyncSnapshot(nowMs: now).goDataToPost)

        // Skip posts GO_SKIP and persists
        model.skipGo(reason: "plan")
        XCTAssertEqual(posted.count, 1)
        XCTAssertEqual(posted[0].0, "GO_SKIP")
        XCTAssertEqual(model.ui.goSkippedBarAt, barAt)

        // Remote TRADE_OPEN + TRADE_CLOSE
        let openEv = SyncBridge.shared.eventJson(
            type: "TRADE_OPEN",
            dataJson: SyncBridge.shared.tradeOpenDataJson(side: .long_, entry: 25400.0.kotlin, stop: 25380.0.kotlin, target: 25440.0.kotlin, loggedAt: now + 1000),
            at: now + 1000,
            device: "phone",
            deviceId: "android-1"
        )
        XCTAssertEqual(model.applyRemoteEvent(openEv, nowMs: now + 1000), "TICKET")
        XCTAssertEqual(model.watcher.ticket?.side.name, "LONG")

        let closeEv = SyncBridge.shared.eventJson(
            type: "TRADE_CLOSE",
            dataJson: SyncBridge.shared.tradeCloseDataJson(loggedAt: now + 1000, closedAt: now + 60_000),
            at: now + 60_000,
            device: "phone",
            deviceId: "android-1"
        )
        XCTAssertEqual(model.applyRemoteEvent(closeEv, nowMs: now + 60_000), "TICKET")
        XCTAssertTrue(model.watcher.ticket?.closed == true)
    }

    func testIosSelfCheckEvaluatesAllSixChecks() {
        let now: Int64 = 1_798_086_425_000
        let allGood = IosSelfCheck.evaluate(.init(
            notificationsAllowed: true,
            authorizationDetermined: true,
            timeSensitiveAllowed: true,
            backgroundRefreshAvailable: true,
            paytmTokenPresent: true,
            paytmTokenValidToday: true,
            paytmTokenExpired: false,
            paytmSavedAtMs: now - 300_000,
            isTradingSession: true,
            lastTickAtMs: now - 20_000,
            nowMs: now,
            syncConfigured: true,
            lastSyncAtMs: now - 10_000,
            lastSyncError: nil
        ))
        XCTAssertEqual(allGood.count, 6)
        XCTAssertTrue(allGood.allSatisfy(\.ok))

        let allBad = IosSelfCheck.evaluate(.init(
            notificationsAllowed: false,
            authorizationDetermined: false,
            timeSensitiveAllowed: false,
            backgroundRefreshAvailable: false,
            paytmTokenPresent: false,
            paytmTokenValidToday: false,
            paytmTokenExpired: false,
            paytmSavedAtMs: nil,
            isTradingSession: true,
            lastTickAtMs: now - 120_000,
            nowMs: now,
            syncConfigured: false,
            lastSyncAtMs: 0,
            lastSyncError: nil
        ))
        XCTAssertEqual(allBad.filter { !$0.ok }.count, 6)
        XCTAssertEqual(allBad.first(where: { $0.id == "notifications" })?.fix, .requestNotifications)
        XCTAssertEqual(allBad.first(where: { $0.id == "paytm_token" })?.fix, .openPaytmLogin)
        XCTAssertEqual(allBad.first(where: { $0.id == "live_feed" })?.fix, .startWatching)
        XCTAssertEqual(allBad.first(where: { $0.id == "sync" })?.fix, .openAppSettings)
    }

    func testMacReportParsing() {
        let raw = """
        {"name":"premarket","day":"2026-12-24","at":1798083000000,"contentType":"text/markdown","body":"# Plan\\nWait for wall"}
        """
        let r = MacReport.parse(json: raw, fallbackName: "premarket")
        XCTAssertEqual(r?.name, "premarket")
        XCTAssertEqual(r?.day, "2026-12-24")
        XCTAssertEqual(r?.contentType, "text/markdown")
        XCTAssertTrue(r?.body.contains("# Plan") == true)
        XCTAssertNil(MacReport.parse(json: nil, fallbackName: "eod"))
    }
}
