import Foundation
import Combine
import NiftyEngine

/**
 * LIVE-ONLY side effects of a session for the Paper twin and Agent screens (Android WatchRepository
 * maybePersistPaperTwin / finalizePaperTwin and the fetchGoAfterGo trigger), observing WatchModel's
 * publishes without touching WatchModel:
 *  - today's paper session is written to PaperTwinStore when the shadow closes, when the GO / your
 *    entry / your skip changes, at or after 15:30 IST, and when live watching ends. Never in replay.
 *  - a new GO while live polls the Mac's `go` report (AgentReportStore.fetchGoAfterGo).
 */
@MainActor
final class PaperTwinRecorder: ObservableObject {
    static let shared = PaperTwinRecorder()

    /// Bumped after each save, so the Paper twin screen reloads the store.
    @Published private(set) var savedCount = 0

    private let watch = WatchModel.shared
    private var sub: AnyCancellable?
    private var lastSavedKey: String?
    private var wasLive = false
    private var lastChoice: String?
    private var lastGoBarAt: Int64?

    func start() {
        guard sub == nil else { return }
        sub = watch.$ui.sink { [weak self] u in self?.onPublish(u) }
    }

    private func onPublish(_ u: WatchUi) {
        let live = u.mode == .live
        defer { wasLive = live }
        guard live else {
            // leaving live (the watcher still holds the day): persist the final record
            if wasLive { persist(now: u.now, force: true) }
            return
        }
        let w = watch.watcher
        let goBarAt = u.firstGo?.barAt
        if !wasLive {
            // a (re)started live day: the GO and choices restored from disk are not news
            lastSavedKey = nil
            lastGoBarAt = goBarAt
            lastChoice = choiceKey(w, u)
        }
        if let g = goBarAt, g != lastGoBarAt { AgentReportStore.shared.fetchGoAfterGo() }
        lastGoBarAt = goBarAt
        let choice = choiceKey(w, u)
        let changed = choice != lastChoice
        lastChoice = choice
        persist(now: u.now, force: changed || Self.istMinutes(u.now) >= 15 * 60 + 30)
    }

    private func choiceKey(_ w: Watcher, _ u: WatchUi) -> String {
        "\(u.firstGo.map { String($0.barAt) } ?? "-")|\(w.ticket.map { "\($0.side.name)@\($0.loggedAt)" } ?? "-")|\(u.goSkippedBarAt.map(String.init) ?? "-")"
    }

    private func persist(now: Int64, force: Bool) {
        let w = watch.watcher
        let s = w.shadow, g = w.firstGo
        let closed = s.map { !$0.open } ?? false
        guard force || closed else { return }
        let entered = g.map { g in w.ticket.map { $0.side == g.side && $0.loggedAt >= g.barAt } ?? false } ?? false
        let skipped = g.map { w.goSkippedBarAt.value == $0.barAt } ?? false
        let session = PaperTwin.shared.buildSession(day: Fmt.date(now), firstGo: g, shadow: s, enteredGo: entered, skippedGo: skipped)
        let key = "\(session.day)|\(session.go.map { String($0.barAt) } ?? "nil")|\(session.result?.name ?? "nil")|\(session.pts.value.map { String($0) } ?? "nil")|\(session.you.name)"
        if key == lastSavedKey { return }
        lastSavedKey = key
        PaperTwinStore.shared.save(session)
        savedCount += 1
    }

    static func istMinutes(_ t: Int64) -> Int { Int(((t + 19_800_000) / 60_000) % 1440) }
}
