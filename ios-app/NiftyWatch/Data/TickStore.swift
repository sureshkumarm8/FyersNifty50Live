import Foundation
import NiftyEngine

/// Today's readings on disk (`Application Support/ticks/<YYYY-MM-DD>.jsonl`), serialized and parsed
/// by the shared Kotlin `AppBridge.tickLine` / `AppBridge.parseTicks`.
final class TickStore: @unchecked Sendable {
    static let shared = TickStore()

    private let baseDir: URL
    private let lock = NSLock()

    init(baseDir: URL? = nil) {
        if let baseDir {
            self.baseDir = baseDir
        } else {
            let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            self.baseDir = appSupport.appendingPathComponent("ticks", isDirectory: true)
        }
    }

    func fileURL(day: String) -> URL {
        baseDir.appendingPathComponent("\(day).jsonl")
    }

    func append(_ tick: Tick) {
        let day = AppBridge.shared.istDate(t: tick.t)
        let line = AppBridge.shared.tickLine(t: tick) + "\n"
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
            // disk write failure shouldn't crash the watch loop
        }
    }

    func read(day: String) -> [Tick] {
        lock.lock()
        let url = fileURL(day: day)
        let text = try? String(contentsOf: url, encoding: .utf8)
        lock.unlock()
        guard let text, !text.isEmpty else { return [] }
        return AppBridge.shared.parseTicks(text: text)
    }

    func rawJSONL(day: String) -> String? {
        let ticks = read(day: day)
        guard !ticks.isEmpty else { return nil }
        return ticks.map { AppBridge.shared.tickLine(t: $0) }.joined(separator: "\n") + "\n"
    }

    func days() -> [String] {
        lock.lock()
        defer { lock.unlock() }
        let items = (try? FileManager.default.contentsOfDirectory(atPath: baseDir.path)) ?? []
        return items
            .filter { $0.hasSuffix(".jsonl") }
            .map { String($0.dropLast(".jsonl".count)) }
            .sorted()
    }
}
