import Foundation
import UserNotifications
import NiftyEngine

/// Local notification router implementing `AlertRouting` (iPhone twin of Android `Notifier.kt`).
/// - Requests permission and exposes current notification + time-sensitive status for Watch setup.
/// - Registers GO category actions: **I entered** and **Skip** (persisted + synced).
/// - Replay = practice: displays an in-app banner only, never spams real notifications.
/// - Live: raises local notifications (time-sensitive when allowed, else active).
/// - Trade-watch: only `TIME_CHECK` notifies (the engine already rings STOP/TARGET/TRAIL/TIME EXIT).
@MainActor
final class AlertRouter: NSObject, ObservableObject, AlertRouting, UNUserNotificationCenterDelegate {
    static let shared = AlertRouter()

    static let goCategoryId = "GO_ALARM"
    static let actionEnteredId = "GO_ENTERED"
    static let actionSkipId = "GO_SKIP"

    struct BannerMessage: Identifiable, Equatable {
        let id = UUID()
        let title: String
        let body: String
        let urgent: Bool
        let at: Int64
        let practice: Bool
    }

    @Published var notificationsAllowed: Bool = false
    @Published var timeSensitiveAllowed: Bool = false
    @Published var authorizationStatus: UNAuthorizationStatus = .notDetermined
    @Published var banner: BannerMessage?
    /// Set when the user taps a GO or alert notification so AppShell opens Decision immediately.
    @Published var pendingDest: String?

    private let center: UNUserNotificationCenter
    private weak var model: WatchModel?
    private var bannerDismissTask: Task<Void, Never>?

    override init() {
        self.center = UNUserNotificationCenter.current()
        super.init()
    }

    func configure(model: WatchModel) {
        self.model = model
        model.alertRouter = self
        model.onTradeWatchAlert = { [weak self] ev, practice in
            self?.routeTradeWatchAlert(ev, practice: practice)
        }
        center.delegate = self
        registerCategories()
        Task { await refreshAuthorization() }
    }

    func registerCategories() {
        let entered = UNNotificationAction(
            identifier: Self.actionEnteredId,
            title: "I entered",
            options: [.foreground]
        )
        let skip = UNNotificationAction(
            identifier: Self.actionSkipId,
            title: "Skip",
            options: []
        )
        let goCategory = UNNotificationCategory(
            identifier: Self.goCategoryId,
            actions: [entered, skip],
            intentIdentifiers: [],
            options: [.customDismissAction]
        )
        center.setNotificationCategories([goCategory])
    }

    func requestAuthorization() async -> Bool {
        do {
            let granted = try await center.requestAuthorization(options: [.alert, .sound, .badge])
            await refreshAuthorization()
            return granted
        } catch {
            await refreshAuthorization()
            return false
        }
    }

    func refreshAuthorization() async {
        let s = await center.notificationSettings()
        authorizationStatus = s.authorizationStatus
        notificationsAllowed = s.authorizationStatus == .authorized || s.authorizationStatus == .provisional || s.authorizationStatus == .ephemeral
        timeSensitiveAllowed = notificationsAllowed && s.timeSensitiveSetting == .enabled
    }

    // MARK: - AlertRouting

    func route(_ alert: WatchAlert, decision: DayDecision, practice: Bool) {
        let title: String
        let body: String
        if alert.kind == .go, let g = decision.go {
            title = decision.title
            let cmp = g.side.isLong ? "≤" : "≥"
            body = "\(g.side.name) off \(Fmt.inr(g.wall)) · entry \(Fmt.inr(g.entry)) · stop \(Fmt.inr(g.stop)) · target \(Fmt.inr(g.target))\nEnter only if Nifty \(cmp) \(Fmt.inr(g.chaseLimit)) · act by \(Fmt.clock(g.validUntil, seconds: true))"
        } else {
            title = alert.title
            body = alert.body
        }

        showBanner(title: title, body: body, urgent: alert.urgent, at: alert.at, practice: practice)

        // Replay is strictly practice — no real notification spam.
        guard !practice else { return }

        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.interruptionLevel = (alert.urgent && timeSensitiveAllowed) ? .timeSensitive : .active
        content.userInfo = Self.userInfo(for: alert, decision: decision)
        if alert.kind == .go {
            content.categoryIdentifier = Self.goCategoryId
            content.relevanceScore = 1.0
        } else if alert.urgent {
            content.relevanceScore = 0.9
        }

        let id = Self.notificationIdentifier(for: alert)
        let req = UNNotificationRequest(identifier: id, content: content, trigger: nil)
        center.add(req) { _ in }
    }

    /// Only `TIME_CHECK` notifies — the engine already rings STOP/TARGET/TRAIL/TIME EXIT.
    func routeTradeWatchAlert(_ ev: TradeAlertEvent, practice: Bool) {
        guard ev.state == .timeCheck else { return }
        let at = practice ? (model?.ui.now ?? Clock.nowMs()) : Clock.nowMs()
        showBanner(title: ev.title, body: ev.body, urgent: false, at: at, practice: practice)
        guard !practice else { return }

        let content = UNMutableNotificationContent()
        content.title = ev.title
        content.body = ev.body
        content.sound = .default
        content.interruptionLevel = .active
        content.userInfo = ["dest": "decision", "kind": "TIME_CHECK"]
        let req = UNNotificationRequest(identifier: "trade-time-check-\(Int(Clock.nowMs() / 1000))", content: content, trigger: nil)
        center.add(req) { _ in }
    }

    /// Send a local test notification (for Watch setup screen).
    func sendTestNotification(afterSeconds: TimeInterval = 3) async {
        let content = UNMutableNotificationContent()
        content.title = "TEST · Nifty50 Watch alert works"
        content.body = timeSensitiveAllowed
            ? "Time-sensitive notifications are enabled."
            : "Standard notification delivered. Enable Time Sensitive in Settings for Focus break-through."
        content.sound = .default
        content.interruptionLevel = timeSensitiveAllowed ? .timeSensitive : .active
        content.userInfo = ["dest": "decision", "kind": "TEST"]
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, afterSeconds), repeats: false)
        let req = UNNotificationRequest(identifier: "test-alert", content: content, trigger: trigger)
        try? await center.add(req)
    }

    func dismissBanner() {
        bannerDismissTask?.cancel()
        banner = nil
    }

    private func showBanner(title: String, body: String, urgent: Bool, at: Int64, practice: Bool) {
        bannerDismissTask?.cancel()
        let msg = BannerMessage(title: title, body: body, urgent: urgent, at: at, practice: practice)
        banner = msg
        bannerDismissTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 6_000_000_000)
            guard !Task.isCancelled else { return }
            if self?.banner?.id == msg.id { self?.banner = nil }
        }
    }

    static func userInfo(for alert: WatchAlert, decision: DayDecision) -> [AnyHashable: Any] {
        var info: [AnyHashable: Any] = [
            "dest": "decision",
            "kind": alert.kind.name
        ]
        if let g = decision.go {
            info["side"] = g.side.name
            info["wall"] = g.wall
            info["entry"] = g.entry
            info["stop"] = g.stop
            info["target"] = g.target
            info["barAt"] = g.barAt
            info["confirmedAt"] = g.confirmedAt
        }
        return info
    }

    static func notificationIdentifier(for alert: WatchAlert) -> String {
        switch alert.kind {
        case .go: return "go-\(alert.at)"
        case .live: return "live"
        case .expired: return "expired"
        case .feed: return "feed"
        case .trade: return "trade-\(alert.at)"
        default: return "alert-\(alert.at)"
        }
    }

    // MARK: - UNUserNotificationCenterDelegate

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .list])
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let actionId = response.actionIdentifier
        let info = response.notification.request.content.userInfo
        Task { @MainActor [weak self] in
            guard let self else { completionHandler(); return }
            self.handleResponse(actionId: actionId, userInfo: info)
            completionHandler()
        }
    }

    func handleResponse(actionId: String, userInfo: [AnyHashable: Any]) {
        guard let m = model else { return }
        let side = Side.from(userInfo["side"] as? String)
        let entry = (userInfo["entry"] as? NSNumber)?.doubleValue
        let stop = (userInfo["stop"] as? NSNumber)?.doubleValue
        let target = (userInfo["target"] as? NSNumber)?.doubleValue
        let wall = (userInfo["wall"] as? NSNumber)?.doubleValue ?? 0
        let barAt = (userInfo["barAt"] as? NSNumber)?.int64Value
        let confirmedAt = (userInfo["confirmedAt"] as? NSNumber)?.int64Value ?? Clock.nowMs()

        switch actionId {
        case Self.actionEnteredId:
            if let side, let barAt {
                m.enterGoFromNotification(side: side, entry: entry, stop: stop, target: target, wall: wall, barAt: barAt, confirmedAt: confirmedAt)
            }
            pendingDest = "decision"
        case Self.actionSkipId:
            if let side, let barAt {
                m.skipGoFromNotification(side: side, barAt: barAt, reason: nil)
            }
        case UNNotificationDefaultActionIdentifier:
            if let dest = userInfo["dest"] as? String {
                pendingDest = dest
            } else {
                pendingDest = "decision"
            }
        default:
            break
        }
    }
}
