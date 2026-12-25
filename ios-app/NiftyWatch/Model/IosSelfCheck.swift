import Foundation
import NiftyEngine

/// Pure, unit-testable iOS self-check model (mirrors Android `SelfCheck.kt` for iOS capabilities).
struct IosSelfCheckItem: Identifiable, Equatable {
    enum Fix: Equatable {
        case requestNotifications
        case openSettings
        case openPaytmLogin
        case startWatching
        case openAppSettings
    }

    let id: String
    let title: String
    let detail: String
    let ok: Bool
    let warnOnly: Bool
    let fixLabel: String?
    let fix: Fix?
}

enum IosSelfCheck {
    struct Facts {
        let notificationsAllowed: Bool
        let authorizationDetermined: Bool
        let timeSensitiveAllowed: Bool
        let backgroundRefreshAvailable: Bool
        let paytmTokenPresent: Bool
        let paytmTokenValidToday: Bool
        let paytmTokenExpired: Bool
        let paytmSavedAtMs: Int64?
        let isTradingSession: Bool
        let lastTickAtMs: Int64?
        let nowMs: Int64
        let syncConfigured: Bool
        let lastSyncAtMs: Int64
        let lastSyncError: String?
    }

    static let feedMaxAgeMs: Int64 = 90_000

    static func evaluate(_ f: Facts) -> [IosSelfCheckItem] {
        var items: [IosSelfCheckItem] = []

        // 1. Notifications allowed
        items.append(IosSelfCheckItem(
            id: "notifications",
            title: "Notifications",
            detail: f.notificationsAllowed ? "Allowed" : "Needed for the GO alert",
            ok: f.notificationsAllowed,
            warnOnly: false,
            fixLabel: f.notificationsAllowed ? nil : (f.authorizationDetermined ? "Settings" : "Allow"),
            fix: f.notificationsAllowed ? nil : (f.authorizationDetermined ? .openSettings : .requestNotifications)
        ))

        // 2. Time-sensitive allowed
        items.append(IosSelfCheckItem(
            id: "time_sensitive",
            title: "Time-sensitive alerts",
            detail: f.timeSensitiveAllowed
                ? "Enabled — breaks through Focus modes"
                : (f.notificationsAllowed ? "Off — enable Time Sensitive in Settings > Nifty50 Watch" : "Allow notifications first"),
            ok: f.timeSensitiveAllowed,
            warnOnly: true,
            fixLabel: f.timeSensitiveAllowed ? nil : "Settings",
            fix: f.timeSensitiveAllowed ? nil : (f.notificationsAllowed ? .openSettings : .requestNotifications)
        ))

        // 3. Background App Refresh
        items.append(IosSelfCheckItem(
            id: "background_refresh",
            title: "Background App Refresh",
            detail: f.backgroundRefreshAvailable
                ? "Available — iOS can wake catch-up refreshes"
                : "Off or restricted — turn on in Settings > General > Background App Refresh",
            ok: f.backgroundRefreshAvailable,
            warnOnly: true,
            fixLabel: f.backgroundRefreshAvailable ? nil : "Settings",
            fix: f.backgroundRefreshAvailable ? nil : .openSettings
        ))

        // 4. Paytm token
        let paytmOk = f.paytmTokenPresent && f.paytmTokenValidToday && !f.paytmTokenExpired
        let paytmDetail: String
        if paytmOk, let savedAt = f.paytmSavedAtMs {
            paytmDetail = "Logged in at \(Fmt.clock(savedAt)) · read-only token"
        } else if paytmOk {
            paytmDetail = "Read-only token ready for today"
        } else if f.paytmTokenExpired {
            paytmDetail = "Paytm token expired — log in again"
        } else if f.paytmTokenPresent && !f.paytmTokenValidToday {
            paytmDetail = "Paytm token is from a previous day — log in for today"
        } else {
            paytmDetail = "You type the OTP on Paytm's own page"
        }
        items.append(IosSelfCheckItem(
            id: "paytm_token",
            title: "Paytm login (today)",
            detail: paytmDetail,
            ok: paytmOk,
            warnOnly: false,
            fixLabel: paytmOk ? "Again" : "Log in",
            fix: .openPaytmLogin
        ))

        // 5. Live feed fresh (≤ 90 s during 09:15–15:30 IST)
        if !f.isTradingSession {
            items.append(IosSelfCheckItem(
                id: "live_feed",
                title: "Live feed",
                detail: "Outside trading hours (09:15–15:30 IST)",
                ok: true,
                warnOnly: false,
                fixLabel: nil,
                fix: nil
            ))
        } else {
            let ageMs = f.lastTickAtMs.map { max(Int64(0), f.nowMs - $0) }
            let fresh = ageMs.map { $0 <= feedMaxAgeMs } ?? false
            let detail: String
            if let ageMs {
                let sec = ageMs / 1000
                detail = fresh ? "Fresh (last tick \(sec)s ago)" : "Stale (last tick \(sec)s ago > 90s)"
            } else {
                detail = "No live tick yet during market hours"
            }
            items.append(IosSelfCheckItem(
                id: "live_feed",
                title: "Live feed",
                detail: detail,
                ok: fresh,
                warnOnly: false,
                fixLabel: fresh ? nil : "Start",
                fix: fresh ? nil : .startWatching
            ))
        }

        // 6. Sync key set and last call OK
        let syncOk = f.syncConfigured && f.lastSyncError == nil && f.lastSyncAtMs > 0
        let syncDetail: String
        if !f.syncConfigured {
            syncDetail = "Sync key not set — iPhone watches alone"
        } else if let err = f.lastSyncError {
            syncDetail = "Last sync failed: \(err)"
        } else if f.lastSyncAtMs <= 0 {
            syncDetail = "Key saved, waiting for first successful call"
        } else {
            syncDetail = "Sync key set and last call OK"
        }
        items.append(IosSelfCheckItem(
            id: "sync",
            title: "Sync with Mac",
            detail: syncDetail,
            ok: syncOk,
            warnOnly: true,
            fixLabel: syncOk ? nil : "Key",
            fix: syncOk ? nil : .openAppSettings
        ))

        return items
    }
}
