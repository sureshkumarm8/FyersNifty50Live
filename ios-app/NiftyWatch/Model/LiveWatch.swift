import Foundation
import BackgroundTasks
import UIKit
import NiftyEngine

/**
 * Live watching controller for iPhone (twin of Android `WatchService.kt` + `DayRunner.kt`).
 *
 * Honest iOS lifecycle:
 * - While the app is active (or in Desk mode), polls Paytm every 30 s aligned to `:00`/`:30` + 2 s
 *   on `ExchangeClock`, writes every tick to `TickStore`, runs the watcher, and syncs off-main.
 * - Auto-starts when the app becomes active on an NSE trading day 09:00–15:35 IST with a valid
 *   Paytm token (if `Preferences.autoStart` is on). Stops at 15:36 and uploads today's ticks once.
 * - Registers `BGAppRefreshTask` (`com.nifty50ops.watch.ios.refresh`) to catch up when iOS grants
 *   background time (feeds one tick + sync + clock; raises GO notification if still inside its
 *   3-minute window).
 */
@MainActor
final class LiveWatch: ObservableObject {
    static let shared = LiveWatch()
    static let refreshTaskId = "com.nifty50ops.watch.ios.refresh"

    @Published private(set) var running: Bool = false
    @Published private(set) var lastError: String?
    @Published private(set) var readings: Int = 0
    @Published private(set) var maxGapSec: Int64 = 0
    @Published private(set) var lastPresence: PresenceSnapshot?

    private weak var model: WatchModel?
    private let paytm: Paytm
    private let sync: SyncService
    private let prefs: Preferences
    private let tickStore: TickStore

    private var loopTask: Task<Void, Never>?
    private var syncRunning = false
    private var lastPresenceFetchMs: Int64 = 0
    private var lastTickAtMs: Int64 = 0
    private var configured = false
    private var bgRegistered = false

    init(
        paytm: Paytm = .shared,
        sync: SyncService = .shared,
        prefs: Preferences = .shared,
        tickStore: TickStore = .shared
    ) {
        self.paytm = paytm
        self.sync = sync
        self.prefs = prefs
        self.tickStore = tickStore
    }

    func configure(model: WatchModel) {
        guard !configured else { return }
        configured = true
        self.model = model
        // Journal trades saved on the Journal screen go to the Mac's journal of record (v1.1 JOURNAL_TRADE)
        let syncService = sync
        SyncPost.send = { dataJSON in
            Task.detached(priority: .utility) { _ = await syncService.postEvent(type: "JOURNAL_TRADE", dataJson: dataJSON) }
        }
        model.syncEventPoster = { [weak self] type, dataJson in
            guard let self else { return }
            Task.detached(priority: .utility) {
                await self.sync.postEvent(type: type, dataJson: dataJson)
            }
        }
        applyDeskMode()
    }

    func registerBackgroundTask() {
        guard !bgRegistered else { return }
        bgRegistered = true
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.refreshTaskId, using: nil) { [weak self] task in
            guard let refresh = task as? BGAppRefreshTask else {
                task.setTaskCompleted(success: false)
                return
            }
            Task { @MainActor [weak self] in
                await self?.handleBackgroundRefresh(refresh)
            }
        }
    }

    func scheduleBackgroundRefresh() {
        let now = Clock.nowMs()
        guard TradingCalendar.shared.isTradingDayMs(epochMs: now) else { return }
        let m = AppBridge.shared.istMinutes(t: now)
        guard m >= 8 * 60 + 55 && m <= 15 * 60 + 40 else { return }
        let req = BGAppRefreshTaskRequest(identifier: Self.refreshTaskId)
        req.earliestBeginDate = Date(timeIntervalSinceNow: 60)
        try? BGTaskScheduler.shared.submit(req)
    }

    /// Should auto-start right now? Pure check, unit-testable.
    static func shouldAutoStart(nowMs: Int64, autoStartEnabled: Bool, tokenValidToday: Bool, alreadyRunning: Bool) -> Bool {
        guard autoStartEnabled, tokenValidToday, !alreadyRunning else { return false }
        guard TradingCalendar.shared.isTradingDayMs(epochMs: nowMs) else { return false }
        let m = AppBridge.shared.istMinutes(t: nowMs)
        return m >= 9 * 60 && m <= 15 * 60 + 35
    }

    func onAppActive() {
        paytm.reload()
        applyDeskMode()
        let now = Clock.nowMs()
        if Self.shouldAutoStart(
            nowMs: now,
            autoStartEnabled: prefs.autoStart,
            tokenValidToday: paytm.loggedInToday(nowMs: now),
            alreadyRunning: running
        ) {
            start()
        }
    }

    func onAppBackground() {
        scheduleBackgroundRefresh()
    }

    func applyDeskMode() {
        UIApplication.shared.isIdleTimerDisabled = running && prefs.deskMode
    }

    func start() {
        guard let model, !running else { return }
        running = true
        lastError = nil
        paytm.reload()
        sync.resetCursor()
        model.beginLiveFromDisk()
        readings = model.ui.ticksToday
        lastTickAtMs = model.ui.lastLiveTickAtMs ?? 0
        applyDeskMode()
        scheduleBackgroundRefresh()
        loopTask?.cancel()
        loopTask = Task { [weak self] in
            await self?.runLoop()
        }
    }

    func stop() {
        loopTask?.cancel()
        loopTask = nil
        running = false
        lastError = nil
        applyDeskMode()
        model?.endLive()
    }

    func refreshPresenceNow() async {
        guard sync.configured else { return }
        let snap = await sync.fetchPresence()
        if let snap {
            lastPresence = snap
            lastPresenceFetchMs = Clock.nowMs()
            model?.updatePeer(snap.mac)
        }
    }

    private func runLoop() async {
        guard let model else { return }
        while !Task.isCancelled && running {
            let now = Clock.nowMs()
            let m = AppBridge.shared.istMinutes(t: now)
            let marketDay = TradingCalendar.shared.isTradingDayMs(epochMs: now)

            if marketDay && m > 15 * 60 + 36 {
                // End of day: upload ticks once (up to 3 attempts), then stop.
                let day = AppBridge.shared.istDate(t: now)
                for _ in 1...3 {
                    let ok = await sync.uploadTicks(day: day, tickStore: tickStore)
                    if ok { break }
                    try? await Task.sleep(nanoseconds: 5_000_000_000)
                }
                model.liveClock(status: "Market closed")
                stop()
                return
            }

            if marketDay && m >= 9 * 60 && m <= 15 * 60 + 35 {
                await performOneTickAndSync(model: model, nowMs: now)
            } else {
                model.liveClock(status: statusText(nowMs: now))
                triggerSyncStep(model: model)
            }

            // Sleep until next :00/:30 + 2 s on the exchange clock.
            let t = Clock.nowMs()
            let next = (t / 30_000 + 1) * 30_000 + 2_000
            let waitMs = min(max(next - t, 1_000), 32_000)
            try? await Task.sleep(nanoseconds: UInt64(waitMs) * 1_000_000)
        }
    }

    private func performOneTickAndSync(model: WatchModel, nowMs: Int64) async {
        if !paytm.loggedInToday(nowMs: nowMs) {
            lastError = paytm.expired ? "Paytm login expired" : "Log in to Paytm"
            model.liveClock(status: statusText(nowMs: nowMs))
        } else {
            let res = await LiveFeed.read(paytm: paytm)
            if let tick = res.tick {
                if lastTickAtMs > 0 {
                    maxGapSec = max(maxGapSec, (tick.t - lastTickAtMs) / 1000)
                }
                lastTickAtMs = tick.t
                readings += 1
                lastError = nil
                model.liveTick(tick, status: statusText(nowMs: Clock.nowMs()))
            } else {
                lastError = res.error
                model.liveClock(status: statusText(nowMs: Clock.nowMs()))
            }
        }
        triggerSyncStep(model: model)
    }

    private func triggerSyncStep(model: WatchModel) {
        guard sync.configured, !syncRunning else { return }
        syncRunning = true
        let snap = model.makeSyncSnapshot()
        let shouldFetchPresence = Clock.nowMs() - lastPresenceFetchMs > 2 * 60_000

        Task { [weak self] in
            defer { self?.syncRunning = false }
            guard let self else { return }
            if let goData = snap.goDataToPost {
                _ = await self.sync.postEvent(type: "GO", dataJson: goData)
            }
            _ = await self.sync.postPresence(
                feedLive: snap.feedLive,
                lastTickAt: snap.lastTickAt,
                ticks: snap.ticks,
                decisionState: snap.decisionState,
                decisionTitle: snap.decisionTitle
            )
            let remoteEvents = await self.sync.pollEvents()
            let presenceSnap: PresenceSnapshot? = shouldFetchPresence ? await self.sync.fetchPresence() : nil

            let now = Clock.nowMs()
            for ev in remoteEvents {
                _ = model.applyRemoteEvent(ev, nowMs: now)
            }
            if let presenceSnap {
                self.lastPresence = presenceSnap
                self.lastPresenceFetchMs = now
                model.updatePeer(presenceSnap.mac)
            }
        }
    }

    /// Background refresh catch-up: reads one tick if valid token, syncs events (adopting GO raises notification if inside 3-min window), runs clock.
    private func handleBackgroundRefresh(_ task: BGAppRefreshTask) async {
        scheduleBackgroundRefresh()
        guard let model else {
            task.setTaskCompleted(success: false)
            return
        }
        var expired = false
        task.expirationHandler = { expired = true }

        let now = Clock.nowMs()
        if !running, paytm.loggedInToday(nowMs: now), TradingCalendar.shared.isTradingDayMs(epochMs: now) {
            let m = AppBridge.shared.istMinutes(t: now)
            if m >= 9 * 60 && m <= 15 * 60 + 35 {
                model.beginLiveFromDisk(nowMs: now)
            }
        }
        if !expired, model.ui.mode == .live {
            await performOneTickAndSync(model: model, nowMs: now)
            // Also poll sync directly so GO caught in background fires right away
            if sync.configured, !expired {
                let events = await sync.pollEvents(nowMs: Clock.nowMs())
                for ev in events {
                    _ = model.applyRemoteEvent(ev, nowMs: Clock.nowMs())
                }
            }
        }
        task.setTaskCompleted(success: !expired)
    }

    private func statusText(nowMs: Int64) -> String {
        var parts: [String] = []
        if let spot = model?.ui.spot {
            parts.append("Nifty \(Fmt.inr(spot))")
        }
        if lastTickAtMs > 0 {
            let age = max(0, (nowMs - lastTickAtMs) / 1000)
            parts.append("last \(age)s ago")
        }
        parts.append("\(readings) readings")
        if maxGapSec > 45 {
            parts.append("max gap \(maxGapSec)s")
        }
        if let lastError {
            parts.append("⚠ \(lastError)")
        }
        return parts.joined(separator: " · ")
    }
}
