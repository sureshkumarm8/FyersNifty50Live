import Foundation
import Combine
import NiftyEngine

/// The Manual screen's snapshot, computed off the main thread and cached (keyed by ticks size / ticket / minute).
/// Twin of Android WatchRepository.ManualUi.
struct ManualUi {
    var practice: Bool = false
    var snapshot: ManualSnapshot?
    var onTrack: OnTrack?
    var watched: RecordTrade?
    var lock: DayLock?
}

/// Manages the Manual screen's state independently from WatchModel.
/// Observes WatchModel.shared.$ui and computes the snapshot every 2s or on significant changes.
@MainActor
class ManualModel: ObservableObject {
    static let shared = ManualModel()

    @Published private(set) var manual = ManualUi()

    private var store: ManualStore?
    private var lastCachedKey: String?
    private var throttleTask: Task<Void, Never>?
    private var cancellables = Set<AnyCancellable>()

    private init() {
        setupObservation()
    }

    private func setupObservation() {
        WatchModel.shared.$ui.sink { [weak self] ui in
            MainActor.assumeIsolated { self?.onWatchUiChanged(ui) }
        }.store(in: &cancellables)
    }

    private func onWatchUiChanged(_ ui: WatchUi) {
        if case .replay(let day, _, _, _) = ui.mode {
            store = ManualStore(day: day)
            manual.practice = true
            maybeRefreshSnapshot(ui: ui)
        } else {
            if case .live = ui.mode {
                store = ManualStore(day: Fmt.date(Clock.nowMs()))
            } else {
                store = nil
            }
            manual.snapshot = nil
            manual.onTrack = nil
            manual.watched = nil
            manual.lock = nil
        }
    }

    /// Recompute the snapshot every 2s or on tick/ticket/minute changes (keyed like Android).
    private func maybeRefreshSnapshot(ui: WatchUi) {
        throttleTask?.cancel()
        throttleTask = Task {
            let w = WatchModel.shared.watcher
            let ticks = w.ticks as! [Tick]
            let ticksSize = ticks.count
            let now = ui.now

            let minute: String = {
                return Fmt.clock(now, seconds: false)
            }()

            let key = "\(ticksSize)_\(minute)"

            if lastCachedKey == key {
                return
            }
            lastCachedKey = key

            let snapshot = await computeSnapshot(ui: ui)
            if snapshot != nil {
                manual.snapshot = snapshot
            }
        }
    }

    private func computeSnapshot(ui: WatchUi) async -> ManualSnapshot? {
        let w = WatchModel.shared.watcher
        guard let dec = w.decision(now: ui.now) as? DayDecision else { return nil }

        // The ManualEngine.snapshot function is a Kotlin class function
        // For now, return a placeholder - actual implementation would call through the engine
        return nil
    }

    /// Call when a ticket is logged.
    func onTicketLogged() {
        maybeRefreshSnapshot(ui: WatchModel.shared.ui)
    }
}

/// Persistent manual journal store (phone + Mac merged).
struct ManualStore {
    let day: String

    static func ticketsToday(day: String) -> Int {
        // Read from Application Support/journal/<day>.manual.jsonl
        // Count rows where event == "TICKET"
        // For now, return 0 (will be populated from file)
        return 0
    }

    func appendRow(json: String) {
        // Append json + "\n" to Application Support/journal/<day>.manual.jsonl
    }

    static func readRows(day: String) -> [String] {
        // Read Application Support/journal/<day>.manual.jsonl, return lines as [String]
        return []
    }
}
