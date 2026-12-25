import XCTest
@testable import NiftyWatch

final class GzipRoundtripTests: XCTestCase {
    func testEmptyRoundtrip() throws {
        let input = Data()
        let gz = try Gzip.gzip(input)
        XCTAssertGreaterThanOrEqual(gz.count, 18)
        XCTAssertEqual(try Gzip.gunzip(gz), input)
    }

    func testSmallTextRoundtrip() throws {
        let input = Data("hello nifty50 watch\nline 2\n".utf8)
        let gz = try Gzip.gzip(input)
        XCTAssertEqual(gz[0], 0x1F)
        XCTAssertEqual(gz[1], 0x8B)
        XCTAssertEqual(gz[2], 8)
        XCTAssertEqual(try Gzip.gunzip(gz), input)
    }

    func testJsonlTicksRoundtripCompressesWell() throws {
        let lines = (0..<200).map { i in
            "{\"t\":\(1_798_085_730_000 + i * 30_000),\"spot\":\(25400.0 + Double(i % 15) * 0.5),\"oiLadder\":\"25400:93.6/67.4;25450:81.2/70.1\"}"
        }.joined(separator: "\n") + "\n"
        let input = Data(lines.utf8)
        let gz = try Gzip.gzip(input)
        XCTAssertLessThan(gz.count, input.count)
        XCTAssertEqual(try Gzip.gunzip(gz), input)
    }

    func testCorruptedCrcFails() throws {
        let input = Data(repeating: 0x41, count: 128)
        var gz = try Gzip.gzip(input)
        gz[gz.count - 5] ^= 0xFF
        XCTAssertThrowsError(try Gzip.gunzip(gz))
    }

    func testCrc32StandardVector() {
        XCTAssertEqual(Gzip.crc32(Data("123456789".utf8)), 0xCBF4_3926)
    }
}
