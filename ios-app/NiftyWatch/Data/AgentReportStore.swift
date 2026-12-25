import Foundation
import NiftyEngine

/**
 * The Mac's v1.2 reports for the Agent and Paper twin screens (port of Android agent/AgentReportFetcher.kt):
 * fetched off the main thread through SyncClient.reportJSON, at most once every 2 minutes per report
 * (persisted across launches) EXCEPT `go` right after a GO, raw envelopes cached on disk, parsed by the
 * shared AgentReports code (ReportsBridge).
 */
@MainActor
final class AgentReportStore: ObservableObject {
    static let shared = AgentReportStore()
    static let throttleMs: Int64 = 2 * 60_000
    static let names = ["brief", "go", "review", "health", "paper"]
    /// +0, +15, +30, +45, +60, +90, +120 s: the Mac posts `go` within ~30 s of the GO.
    static let goRetryDelaysMs: [Int64] = [0, 15_000, 15_000, 15_000, 15_000, 30_000, 30_000]

    struct Parsed {
        var brief: ReportResult<BriefReport> = ReportResult(status: .missing, day: nil, at: nil, data: nil, error: nil)
        var go: ReportResult<GoReport> = ReportResult(status: .missing, day: nil, at: nil, data: nil, error: nil)
        var review: ReportResult<ReviewReport> = ReportResult(status: .missing, day: nil, at: nil, data: nil, error: nil)
        var health: ReportResult<HealthReport> = ReportResult(status: .missing, day: nil, at: nil, data: nil, error: nil)
        var paper: ReportResult<PaperReport> = ReportResult(status: .missing, day: nil, at: nil, data: nil, error: nil)
    }

    @Published private(set) var reports = Parsed()
    @Published private(set) var loading = false
    @Published private(set) var syncConfigured = SyncClient.shared.configured

    private let cache: Cache
    private var inFlight = 0
    private var goRetry: Task<Void, Never>?

    init(cache: Cache = Cache(dir: FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("agent", isDirectory: true)),
         fetch: @escaping @Sendable (String) async throws -> String? = { try await SyncClient.shared.reportJSON($0) },
         configured: @escaping () -> Bool = { SyncClient.shared.configured },
         realNow: @escaping @Sendable () -> Int64 = { Clock.nowMs() }) {
        self.cache = cache
        self.fetch = fetch
        self.configured = configured
        self.realNow = realNow
        republish()
    }

    private let fetch: @Sendable (String) async throws -> String?
    private let configured: () -> Bool
    private let realNow: @Sendable () -> Int64

    /// Remaining throttle ms before `name` may be fetched again (0 = allowed now).
    func cooldownRemainingMs(_ name: String) -> Int64 {
        let elapsed = realNow() - cache.lastFetch(name)
        return elapsed >= Self.throttleMs ? 0 : Self.throttleMs - elapsed
    }

    /// Brief, go, review, health (the Agent screen), honouring the throttle.
    func refreshAgentReports() async { await refresh(["brief", "go", "review", "health"]) }

    /// The `paper` report (the Paper twin screen), honouring the throttle.
    func refreshPaperReport() async { await refresh(["paper"]) }

    /// Right after a GO (live): poll `go` with force until today's report is there.
    func fetchGoAfterGo() {
        goRetry?.cancel()
        goRetry = Task { [weak self] in
            for wait in Self.goRetryDelaysMs {
                if wait > 0 { try? await Task.sleep(nanoseconds: UInt64(wait) * 1_000_000) }
                guard let self, !Task.isCancelled else { return }
                await self.refresh(["go"], force: true)
                if self.reports.go.status == .ok { break }
            }
        }
    }

    func refresh(_ names: [String], force: Bool = false) async {
        syncConfigured = configured()
        guard syncConfigured else { republish(); return }
        let due = names.filter { force || realNow() - cache.lastFetch($0) >= Self.throttleMs }
        guard !due.isEmpty else { republish(); return }
        let stamp = realNow()
        for n in due { cache.setLastFetch(n, stamp) }
        inFlight += 1; loading = true
        let fetch = self.fetch, cache = self.cache
        await Task.detached(priority: .utility) {
            for n in due {
                // a failed or empty fetch keeps the cached copy (Android: Sync.getReport → null)
                if let raw = try? await fetch(n) { cache.setRaw(n, raw) }
            }
        }.value
        inFlight -= 1; loading = inFlight > 0
        republish()
    }

    /// Re-parse the cached envelopes against today's IST date.
    func republish() {
        syncConfigured = configured()
        let today = Fmt.date(Clock.nowMs())
        let b = ReportsBridge.shared
        var p = Parsed()
        p.brief = b.parseBrief(raw: cache.raw("brief"), todayIst: today)
        p.go = b.parseGo(raw: cache.raw("go"), todayIst: today)
        p.review = b.parseReview(raw: cache.raw("review"), todayIst: today)
        p.health = b.parseHealth(raw: cache.raw("health"))
        p.paper = b.parsePaper(raw: cache.raw("paper"))
        reports = p
    }

    /// Raw envelopes (Application Support/agent/<name>.json) and last-fetch times (UserDefaults; not secret).
    final class Cache: @unchecked Sendable {
        let dir: URL
        let defaults: UserDefaults
        private let lock = NSLock()
        init(dir: URL, defaults: UserDefaults = .standard) { self.dir = dir; self.defaults = defaults }

        func raw(_ name: String) -> String? {
            lock.lock(); defer { lock.unlock() }
            return try? String(contentsOf: dir.appendingPathComponent("\(name).json"), encoding: .utf8)
        }
        func setRaw(_ name: String, _ raw: String) {
            lock.lock(); defer { lock.unlock() }
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try? Data(raw.utf8).write(to: dir.appendingPathComponent("\(name).json"), options: .atomic)
        }
        func lastFetch(_ name: String) -> Int64 { Int64(defaults.double(forKey: "agentReportTs.\(name)")) }
        func setLastFetch(_ name: String, _ t: Int64) { defaults.set(Double(t), forKey: "agentReportTs.\(name)") }
    }
}
