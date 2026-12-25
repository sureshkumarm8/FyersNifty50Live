import Foundation
import NiftyEngine

/// Persists non-secret intra-day watcher state so a relaunch restores the exact day
/// without repeating alerts or forgetting an entered trade / skip (twin of Android `day_state` prefs).
final class DayStateStore: @unchecked Sendable {
    static let shared = DayStateStore()
    private let defaults: UserDefaults

    private enum Keys {
        static let sentDay = "dayState.sentDay"
        static let sentKeys = "dayState.sentKeys"
        static let ticketDay = "dayState.ticketDay"
        static let ticket = "dayState.ticket"
        static let skipDay = "dayState.skipDay"
        static let skipBarAt = "dayState.skipBarAt"
        static let skipReason = "dayState.skipReason"
        static let stopHitDay = "dayState.stopHitDay"
        static let taDay = "dayState.taDay"
        static let taKey = "dayState.taKey"
        static let taSent = "dayState.taSent"
        static let taExit = "dayState.taExit"
        static let taFired = "dayState.taFired"
    }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    func saveSent(_ keys: Set<String>, day: String) {
        defaults.set(day, forKey: Keys.sentDay)
        defaults.set(Array(keys), forKey: Keys.sentKeys)
    }

    func loadSent(day: String) -> Set<String> {
        guard defaults.string(forKey: Keys.sentDay) == day else { return [] }
        return Set(defaults.stringArray(forKey: Keys.sentKeys) ?? [])
    }

    func saveTicket(_ ticket: TradeTicket?, day: String) {
        defaults.set(day, forKey: Keys.ticketDay)
        guard let t = ticket else {
            defaults.removeObject(forKey: Keys.ticket)
            return
        }
        let parts: [String] = [
            String(t.loggedAt),
            t.side.name,
            t.entry.value.map { String($0) } ?? "",
            t.stop.value.map { String($0) } ?? "",
            t.target.value.map { String($0) } ?? "",
            t.closed ? "true" : "false"
        ]
        defaults.set(parts.joined(separator: "|"), forKey: Keys.ticket)
    }

    func loadTicket(day: String) -> TradeTicket? {
        guard defaults.string(forKey: Keys.ticketDay) == day,
              let raw = defaults.string(forKey: Keys.ticket) else { return nil }
        let f = raw.split(separator: "|", omittingEmptySubsequences: false).map(String.init)
        guard f.count >= 6,
              let loggedAt = Int64(f[0]),
              let side = Side.from(f[1]) else { return nil }
        let entry = f[2].isEmpty ? nil : Double(f[2])
        let stop = f[3].isEmpty ? nil : Double(f[3])
        let target = f[4].isEmpty ? nil : Double(f[4])
        let closed = f[5] == "true"
        return TradeTicket(
            loggedAt: loggedAt,
            side: side,
            entry: entry.kotlin,
            stop: stop.kotlin,
            target: target.kotlin,
            closed: closed,
            targetHit: false,
            trail: nil,
            timeExitSent: false
        )
    }

    func saveGoSkip(barAt: Int64?, reason: String?, day: String) {
        defaults.set(day, forKey: Keys.skipDay)
        if let barAt {
            defaults.set(Double(barAt), forKey: Keys.skipBarAt)
            if let reason {
                defaults.set(String(reason.prefix(200)), forKey: Keys.skipReason)
            } else {
                defaults.removeObject(forKey: Keys.skipReason)
            }
        } else {
            defaults.removeObject(forKey: Keys.skipBarAt)
            defaults.removeObject(forKey: Keys.skipReason)
        }
    }

    func loadGoSkip(day: String) -> Int64? {
        guard defaults.string(forKey: Keys.skipDay) == day,
              defaults.object(forKey: Keys.skipBarAt) != nil else { return nil }
        let v = Int64(defaults.double(forKey: Keys.skipBarAt))
        return v > 0 ? v : nil
    }

    func saveStopHitDay(_ day: String) {
        defaults.set(day, forKey: Keys.stopHitDay)
    }

    func loadStopHitDay(day: String) -> String? {
        defaults.string(forKey: Keys.stopHitDay) == day ? day : nil
    }

    struct TradeAlertsSnapshot {
        let key: String?
        let sent: Set<String>
        let lastExit: TradeAlertState?
        let guardFired: Bool
    }

    func saveTradeAlerts(day: String, key: String?, sent: Set<String>, lastExit: TradeAlertState?, guardFired: Bool) {
        defaults.set(day, forKey: Keys.taDay)
        if let key { defaults.set(key, forKey: Keys.taKey) } else { defaults.removeObject(forKey: Keys.taKey) }
        defaults.set(Array(sent), forKey: Keys.taSent)
        if let lastExit { defaults.set(lastExit.name, forKey: Keys.taExit) } else { defaults.removeObject(forKey: Keys.taExit) }
        defaults.set(guardFired, forKey: Keys.taFired)
    }

    func loadTradeAlerts(day: String) -> TradeAlertsSnapshot {
        guard defaults.string(forKey: Keys.taDay) == day else {
            return TradeAlertsSnapshot(key: nil, sent: [], lastExit: nil, guardFired: false)
        }
        let sent = Set(defaults.stringArray(forKey: Keys.taSent) ?? [])
        let exitRaw = defaults.string(forKey: Keys.taExit)
        let exitState: TradeAlertState? = {
            switch exitRaw {
            case "STOP_TOUCHED": return .stopTouched
            case "STOP_HIT": return .stopHit
            case "TIME_CHECK": return .timeCheck
            case "TARGET": return .target
            default: return nil
            }
        }()
        return TradeAlertsSnapshot(
            key: defaults.string(forKey: Keys.taKey),
            sent: sent,
            lastExit: exitState,
            guardFired: defaults.bool(forKey: Keys.taFired)
        )
    }
}
