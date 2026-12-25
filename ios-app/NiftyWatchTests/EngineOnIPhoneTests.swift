import XCTest
import NiftyEngine
@testable import NiftyWatch

/// The bundled replay days decode and drive the shared engine to the same GO the golden data records.
final class EngineOnIPhoneTests: XCTestCase {
    func testGunzipAndParseReplayDay() throws {
        let ticks = try XCTUnwrap(WatchModel.loadReplayDay("2026-12-24"))
        XCTAssertGreaterThan(ticks.count, 300)
        XCTAssertEqual(AppBridge.shared.istDate(t: ticks[0].t), "2026-12-24")
    }

    func testReplayOf2026_12_24ProducesTheRecordedGo() throws {
        let ticks = try XCTUnwrap(WatchModel.loadReplayDay("2026-12-24"))
        let w = AppBridge.shared.makeWatcher { _ in }
        for t in ticks { w.onTick(tick: t, now: t.t + 3_000) }
        let go = try XCTUnwrap(w.firstGo)
        // golden/2026-12-24.expected.json: first GO = SHORT off 25400, bar 09:56, entry 25390.6
        XCTAssertEqual(go.side.name, "SHORT")
        XCTAssertEqual(go.wall, 25400)
        XCTAssertEqual(go.barAt, 1_798_086_360_000)
        XCTAssertEqual(go.entry, 25390.6, accuracy: 1e-9)
    }

    func testGzipRejectsNonGzip() {
        XCTAssertThrowsError(try Gzip.gunzip(Data("not gzip at all, long enough".utf8)))
    }
}
