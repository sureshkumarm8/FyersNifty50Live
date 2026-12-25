import Foundation
import NiftyEngine

/**
 * THE PHONE'S MANUAL JOURNAL — Application Support/journal/<day>.manual.jsonl, the same row shapes as the
 * Mac's ~/TradingJournal/<day>/manual.jsonl (port of Android data/ManualStore.kt): TICKET rows (Plan the
 * trade) and TRADE rows (journal form). Rows are built and read by the shared Kotlin code (ManualBridge);
 * this type only owns the files.
 */
final class ManualStore: @unchecked Sendable {
    static let shared = ManualStore(dir: ManualStore.defaultDir)

    static var defaultDir: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("journal", isDirectory: true)
    }

    let dir: URL
    private let lock = NSLock()

    init(dir: URL) { self.dir = dir }

    private func file(_ day: String) -> URL { dir.appendingPathComponent("\(day).manual.jsonl") }

    /// Append one JSON row (a line built by ManualBridge.ticketRow / tradeRow).
    func append(day: String, line: String) {
        lock.lock(); defer { lock.unlock() }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = file(day)
        let data = Data((line + "\n").utf8)
        if let h = try? FileHandle(forWritingTo: url) {
            defer { try? h.close() }
            _ = try? h.seekToEnd()
            try? h.write(contentsOf: data)
        } else {
            try? data.write(to: url, options: .atomic)
        }
    }

    /// One day's file text ("" when there is none).
    func text(day: String) -> String {
        lock.lock(); defer { lock.unlock() }
        return (try? String(contentsOf: file(day), encoding: .utf8)) ?? ""
    }

    /// Every day's file: day → text.
    func allFiles() -> [String: String] {
        lock.lock(); defer { lock.unlock() }
        let names = (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []
        var out: [String: String] = [:]
        for n in names where n.hasSuffix(".manual.jsonl") {
            out[String(n.dropLast(".manual.jsonl".count))] = (try? String(contentsOf: dir.appendingPathComponent(n), encoding: .utf8)) ?? ""
        }
        return out
    }

    /// TICKET rows logged on the IST day of `now`.
    func ticketsToday(now: Int64) -> Int { Int(ManualBridge.shared.ticketCount(fileText: text(day: Fmt.date(now)))) }

    /// Every TRADE row on the phone as a RecordTrade (newest day first).
    func phoneRecord() -> [RecordTrade] {
        allFiles().sorted { $0.key > $1.key }.flatMap { day, text in
            text.split(separator: "\n").compactMap { ManualBridge.shared.tradeRecord(day: day, line: String($0)) }
        }
    }

    /// Phone + the Mac's `journal` report body, one per (date, entry HH:MM); the Mac's copy wins.
    func mergedRecord(macReportBody: String?) -> [RecordTrade] {
        ManualBridge.shared.mergedRecord(phoneFiles: allFiles(), macReportBody: macReportBody)
    }
}
