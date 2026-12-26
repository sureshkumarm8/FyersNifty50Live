import Foundation
import NiftyEngine

/// Codable mirror of `TradeRecord` JSON produced by `TradesBridge.records(...)`.
/// Never recompute pts, MFE/MAE, result, followedPlan, or timeline in Swift.
struct TradeRecordDTO: Codable, Identifiable, Equatable {
    struct FollowedPlanDTO: Codable, Equatable {
        let inWindow: Bool?
        let stopKept: Bool?
        let oneTradeADay: Bool
        let allKept: Bool
    }

    struct TimelineStepDTO: Codable, Equatable {
        let at: Int64
        let kind: String
        let label: String
        let text: String
        let spot: Double?
        let alertKind: String?
    }

    let day: String
    let side: String
    let entry: Double?
    let stop: Double?
    let target: Double?
    let goBarAt: Int64?
    let enteredAt: Int64
    let exitedAt: Int64?
    let exitSpot: Double?
    let exitReason: String?
    let pts: Double?
    let livePts: Double?
    let result: String
    let heldMin: Int
    let mfe: Double?
    let mae: Double?
    let followedPlan: FollowedPlanDTO
    let timeline: [TimelineStepDTO]

    var id: String { "\(day)|\(enteredAt)|\(side)" }
    var isOpen: Bool { result == "OPEN" }
    var isLong: Bool { side == "LONG" }
    var displayPts: Double? { pts ?? livePts }

    static func decodeList(from json: String) -> [TradeRecordDTO] {
        guard let data = json.data(using: .utf8) else { return [] }
        return (try? JSONDecoder().decode([TradeRecordDTO].self, from: data)) ?? []
    }
}

/// Append-only per-day trade event log at `Application Support/trades/<day>.jsonl`
/// (shared JSONL format with Android `data/TradeStore.kt` via `TradesBridge`).
/// Replay days are practice and must NEVER be written here.
final class TradeStore: @unchecked Sendable {
    static let shared = TradeStore()

    private let baseDir: URL
    private let tickStore: TickStore
    private let lock = NSLock()

    init(baseDir: URL? = nil, tickStore: TickStore = .shared) {
        if let baseDir {
            self.baseDir = baseDir
        } else {
            let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            self.baseDir = appSupport.appendingPathComponent("trades", isDirectory: true)
        }
        self.tickStore = tickStore
    }

    func fileURL(day: String) -> URL {
        baseDir.appendingPathComponent("\(day).jsonl")
    }

    func append(day: String, eventLine: String) {
        let line = eventLine.hasSuffix("\n") ? eventLine : (eventLine + "\n")
        guard let data = line.data(using: .utf8) else { return }
        lock.lock()
        defer { lock.unlock() }
        do {
            try FileManager.default.createDirectory(at: baseDir, withIntermediateDirectories: true)
            let url = fileURL(day: day)
            if FileManager.default.fileExists(atPath: url.path) {
                let handle = try FileHandle(forWritingTo: url)
                defer { try? handle.close() }
                try handle.seekToEnd()
                try handle.write(contentsOf: data)
            } else {
                try data.write(to: url, options: .atomic)
            }
        } catch {
            // Disk write failure shouldn't crash the watch loop.
        }
    }

    func readJSONL(day: String) -> String {
        lock.lock()
        let url = fileURL(day: day)
        let text = try? String(contentsOf: url, encoding: .utf8)
        lock.unlock()
        return text ?? ""
    }

    /// All days with a trade log, newest first.
    func days() -> [String] {
        lock.lock()
        defer { lock.unlock() }
        let items = (try? FileManager.default.contentsOfDirectory(atPath: baseDir.path)) ?? []
        return items
            .filter { $0.hasSuffix(".jsonl") }
            .map { String($0.dropLast(".jsonl".count)) }
            .sorted(by: >)
    }

    /// Build `TradeRecordDTO`s for `day` via shared Kotlin `TradesBridge.records(...)`.
    func records(
        day: String,
        eventsJsonl: String? = nil,
        ticksJsonl: String? = nil,
        now: Int64 = Clock.nowMs()
    ) -> [TradeRecordDTO] {
        let evText = eventsJsonl ?? readJSONL(day: day)
        guard !evText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return [] }
        let tkText = ticksJsonl ?? tickStore.rawJSONL(day: day) ?? ""
        let json = TradesBridge.shared.records(day: day, eventsJsonl: evText, ticksJsonl: tkText, now: now)
        return TradeRecordDTO.decodeList(from: json)
    }

    /// Closed (and any leftover) trade records from past days, newest first.
    func history(excludeDay: String? = nil, now: Int64 = Clock.nowMs()) -> [TradeRecordDTO] {
        var out: [TradeRecordDTO] = []
        for day in days() {
            if let excludeDay, !excludeDay.isEmpty, day == excludeDay { continue }
            let dayRecords = records(day: day, now: now)
            out.append(contentsOf: dayRecords.sorted { $0.enteredAt > $1.enteredAt })
        }
        return out
    }
}
