import XCTest
import NiftyEngine
@testable import NiftyWatch

final class LiveLayerTests: XCTestCase {
    func testExchangeClockOffsetAndSlowSampleIgnored() {
        let clock = ExchangeClock()
        // serverDate = 1000000 -> +500 = 1000500. midpoint = 999500 -> offset = +1000
        clock.sample(serverDateMs: 1_000_000, sentMs: 999_000, recvMs: 1_000_000)
        XCTAssertTrue(clock.synced)
        XCTAssertEqual(clock.offsetMs, 1_000)

        // Slow RTT (> 5000 ms) must be ignored
        clock.sample(serverDateMs: 2_000_000, sentMs: 990_000, recvMs: 1_000_000)
        XCTAssertEqual(clock.offsetMs, 1_000)

        XCTAssertNotNil(ExchangeClock.parseHttpDate("Thu, 24 Dec 2026 04:00:00 GMT"))
        XCTAssertNil(ExchangeClock.parseHttpDate("not a date"))
    }

    func testPaytmExtractRequestTokenIgnoresLoginHosts() {
        XCTAssertNil(Paytm.extractRequestToken(from: "https://login.paytmmoney.com/merchant-login?requestToken=abc"))
        XCTAssertNil(Paytm.extractRequestToken(from: "https://passcode.paytmmoney.com/verify?requestToken=abc"))
        XCTAssertNil(Paytm.extractRequestToken(from: "https://accounts.paytmmoney.com/step?requestToken=abc"))

        XCTAssertEqual(
            Paytm.extractRequestToken(from: "https://fyers-nifty50-live.vercel.app/callback?state=1&requestToken=tok%2B123&foo=bar"),
            "tok+123"
        )
        XCTAssertEqual(
            Paytm.extractRequestToken(from: "https://example.com/done#requestToken=fragTok"),
            "fragTok"
        )
        XCTAssertNil(Paytm.extractRequestToken(from: "https://example.com/done?state=1"))
    }

    func testPaytmQuoteParsing() {
        let json = """
        {"data":[
          {"security_id":"13","last_price":25410.25,"ohlc":{"open":25400.0},"found":true},
          {"security_id":"55328","lp":120.5,"oi":9360000,"found":"true"},
          {"security_id":"999","last_price":0,"found":false}
        ]}
        """
        let quotes = Paytm.parseQuotes(json: json)
        XCTAssertEqual(quotes.count, 3)
        XCTAssertEqual(quotes[0].id, "13")
        XCTAssertEqual(quotes[0].last, 25410.25, accuracy: 0.001)
        XCTAssertEqual(quotes[0].open, 25400.0)
        XCTAssertTrue(quotes[0].found)
        XCTAssertEqual(quotes[1].oi, 9_360_000)
        XCTAssertFalse(quotes[2].found)
    }

    func testPaytmSessionKeychainLifecycle() {
        let testKey = "test.paytmSession.\(UUID().uuidString)"
        let paytm = Paytm(keyName: testKey)
        defer { paytm.logout() }

        let now: Int64 = 1_798_086_425_000 // 2026-12-24 09:57:05 IST
        XCTAssertFalse(paytm.loggedInToday(nowMs: now))

        paytm.save(readToken: "secret-read-token", nowMs: now, expiresAt: now + 3_600_000)
        XCTAssertTrue(paytm.loggedInToday(nowMs: now))
        XCTAssertFalse(paytm.loggedInToday(nowMs: now + 3_600_000)) // expired
        XCTAssertFalse(paytm.loggedInToday(nowMs: now + 86_400_000)) // next day

        paytm.markExpired()
        XCTAssertFalse(paytm.loggedInToday(nowMs: now))

        paytm.logout()
        XCTAssertNil(paytm.session)
        XCTAssertFalse(paytm.expired)
    }

    func testOptionsCatalogParseCSVAndOiLadder() {
        let csv = """
        "security_id","symbol","col2","col3","col4","col5","col6","col7","exchange","col9","col10","expiry_date","strike_price"
        "1001","NIFTY-24Dec2026-25400-PE","x","x","x","x","x","x","NSE","x","x","2026-12-24 14:30:00","25400.0"
        "1002","NIFTY-24Dec2026-25400-CE","x","x","x","x","x","x","NSE","x","x","2026-12-24 14:30:00","25400.0"
        "1003","NIFTY-24Dec2026-25450-CE","x","x","x","x","x","x","NSE","x","x","2026-12-24 14:30:00","25450.0"
        "1004","NIFTY-31Dec2026-25400-PE","x","x","x","x","x","x","NSE","x","x","2026-12-31 14:30:00","25400.0"
        "1005","BANKNIFTY-24Dec2026-50000-PE","x","x","x","x","x","x","NSE","x","x","2026-12-24 14:30:00","50000.0"
        "1006","NIFTY-17Dec2026-25400-PE","x","x","x","x","x","x","NSE","x","x","2026-12-17 14:30:00","25400.0"
        """
        let parsed = OptionsCatalog.parseCSV(csv, today: "2026-12-24")
        XCTAssertEqual(parsed.expiry, "2026-12-24")
        XCTAssertEqual(parsed.contracts.count, 3)

        let rows: [(OptionsCatalog.Contract, Double?)] = [
            (parsed.contracts[0], 9_365_000), // 93.65 lakh -> 93.7 half-up
            (parsed.contracts[1], 6_740_000), // 67.4 lakh
            (parsed.contracts[2], nil),
            (OptionsCatalog.Contract(id: "far", strike: 26500, ce: true), 99_999_999)
        ]
        let ladder = OiLadder.build(rows: rows, spot: 25410)
        XCTAssertEqual(ladder, "25400:93.7/67.4;25450:0.0/0.0")
    }

    func testBundledStocksLoaded() {
        let ids = Stocks.ids()
        XCTAssertEqual(ids.count, 48)
        XCTAssertTrue(ids.contains("1333")) // HDFCBANK
    }

    func testTickStoreRoundtrip() throws {
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("nifty-ticks-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: tmp) }
        let store = TickStore(baseDir: tmp)

        let t1 = Tick(t: 1_798_085_730_000, spot: 25410.5, oiLadder: "25400:10.0/8.0", open: 25400.0.kotlin, adv: 28.0.kotlin, dec: 20.0.kotlin)
        let t2 = Tick(t: 1_798_085_760_000, spot: 25415.0, oiLadder: nil, open: nil, adv: nil, dec: nil)
        store.append(t1)
        store.append(t2)

        XCTAssertEqual(store.days(), ["2026-12-24"])
        let loaded = store.read(day: "2026-12-24")
        XCTAssertEqual(loaded.count, 2)
        XCTAssertEqual(loaded[0].spot, 25410.5, accuracy: 0.001)
        XCTAssertEqual(loaded[0].oiLadder, "25400:10.0/8.0")
        XCTAssertNil(loaded[1].oiLadder)
        XCTAssertNotNil(store.rawJSONL(day: "2026-12-24"))
    }

    @MainActor
    func testLiveWatchAutoStartWindow() {
        // 2026-12-24 is Thursday (trading day)
        let open900: Int64 = 1_798_083_000_000 // 09:00:00 IST
        let before: Int64 = open900 - 60_000   // 08:59:00 IST
        let after: Int64 = 1_798_106_760_000   // 15:36:00 IST
        let sunday: Int64 = 1_798_342_200_000  // 2026-12-27 Sunday 09:00 IST

        XCTAssertTrue(LiveWatch.shouldAutoStart(nowMs: open900, autoStartEnabled: true, tokenValidToday: true, alreadyRunning: false))
        XCTAssertFalse(LiveWatch.shouldAutoStart(nowMs: before, autoStartEnabled: true, tokenValidToday: true, alreadyRunning: false))
        XCTAssertFalse(LiveWatch.shouldAutoStart(nowMs: after, autoStartEnabled: true, tokenValidToday: true, alreadyRunning: false))
        XCTAssertFalse(LiveWatch.shouldAutoStart(nowMs: sunday, autoStartEnabled: true, tokenValidToday: true, alreadyRunning: false))
        XCTAssertFalse(LiveWatch.shouldAutoStart(nowMs: open900, autoStartEnabled: false, tokenValidToday: true, alreadyRunning: false))
        XCTAssertFalse(LiveWatch.shouldAutoStart(nowMs: open900, autoStartEnabled: true, tokenValidToday: false, alreadyRunning: false))
        XCTAssertFalse(LiveWatch.shouldAutoStart(nowMs: open900, autoStartEnabled: true, tokenValidToday: true, alreadyRunning: true))
    }
}
