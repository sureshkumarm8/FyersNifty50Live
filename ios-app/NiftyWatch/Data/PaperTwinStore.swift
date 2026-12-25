import Foundation
import NiftyEngine

/**
 * Paper twin sessions at Application Support/paper/<day>.json (port of Android agent/PaperTwinStore.kt),
 * in the shared PaperTwin JSON shape. Replay days are practice and are NEVER written here.
 */
final class PaperTwinStore: @unchecked Sendable {
    static let shared = PaperTwinStore(dir: FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("paper", isDirectory: true))

    let dir: URL
    private let lock = NSLock()
    init(dir: URL) { self.dir = dir }

    func save(_ s: PaperSession) {
        lock.lock(); defer { lock.unlock() }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try? Data(ReportsBridge.shared.paperSessionJson(s: s).utf8).write(to: dir.appendingPathComponent("\(s.day).json"), options: .atomic)
    }

    func load(day: String) -> PaperSession? {
        lock.lock(); defer { lock.unlock() }
        guard let raw = try? String(contentsOf: dir.appendingPathComponent("\(day).json"), encoding: .utf8) else { return nil }
        return PaperTwin.shared.parseJsonString(raw: raw, source: "phone")
    }

    /// Every saved session, newest day first.
    func loadAll() -> [PaperSession] {
        lock.lock(); defer { lock.unlock() }
        let names = (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []
        return names.filter { $0.hasSuffix(".json") }.compactMap { n in
            (try? String(contentsOf: dir.appendingPathComponent(n), encoding: .utf8)).flatMap { PaperTwin.shared.parseJsonString(raw: $0, source: "phone") }
        }.sorted { $0.day > $1.day }
    }
}
