import Foundation
import NiftyEngine

/// Mac / Android presence summary from GET `?action=presence` (SYNC_PROTOCOL.md v1.2).
struct PeerPresence: Equatable {
    let live: Bool
    let offlineSinceIst: String?
    let configured: Bool
    let lastTickAt: Int64?
    let ticks: Int?
    let decisionTitle: String?
}

struct PresenceSnapshot: Equatable {
    let mac: PeerPresence
    let phone: PeerPresence
    let iphone: PeerPresence
    let serverNow: Int64
}

/**
 * Device sync v1.2 client (port of Android `data/Sync.kt`).
 * Uses `SyncClient` for transport (`device: "iphone"`, Keychain `x-ops-key`) and `SyncBridge`
 * for every JSON payload and merge rule (shared Kotlin `SyncWire`).
 *
 * Best-effort: never throws to callers, never logs the sync key, never blocks the watcher.
 */
final class SyncService: @unchecked Sendable {
    static let shared = SyncService()
    static let appName = "ios"

    private let client: SyncClient
    private let defaults: UserDefaults
    private let lock = NSLock()
    private var seenIds: Set<String> = []
    private var seenDay: String?

    private enum Keys {
        static let lastSyncAt = "sync.lastSyncAt"
        static let lastError = "sync.lastError"
        static let cursorDay = "sync.eventsNext.day"
        static let cursorSeq = "sync.eventsNext.seq"
        static let uploadedDay = "sync.ticksUploadedDay"
    }

    init(client: SyncClient = .shared, defaults: UserDefaults = .standard) {
        self.client = client
        self.defaults = defaults
    }

    var configured: Bool { client.configured }
    var deviceId: String { client.deviceId }

    var lastSyncAtMs: Int64 {
        Int64(defaults.double(forKey: Keys.lastSyncAt))
    }

    var lastError: String? {
        defaults.string(forKey: Keys.lastError)
    }

    var lastTicksUploadedDay: String? {
        defaults.string(forKey: Keys.uploadedDay)
    }

    func resetCursor() {
        defaults.removeObject(forKey: Keys.cursorDay)
        defaults.removeObject(forKey: Keys.cursorSeq)
        lock.lock()
        seenIds.removeAll()
        seenDay = nil
        lock.unlock()
    }

    /// Test the saved sync key against Vercel (plain-English message, never includes the key).
    func verify() async -> (ok: Bool, message: String) {
        guard client.configured else { return (false, "No key saved.") }
        do {
            _ = try await client.get(["action": "presence"])
            markSuccess()
            return (true, "Vercel accepts the key · Sync is ready.")
        } catch let SyncClient.SyncError.http(code, msg) {
            let text: String
            switch code {
            case 503:
                text = "Saved. Vercel has no OPS_PUSH_KEY yet: add it in Vercel → Settings → Environment Variables, then Redeploy."
            case 401:
                text = "Saved, but Vercel rejects this key: it must match the Mac's OPS_PUSH_KEY (.env.local)."
            default:
                text = "Saved. Vercel answered HTTP \(code)\(msg.isEmpty ? "" : ": \(msg)")."
            }
            markError("HTTP \(code)")
            return (false, text)
        } catch {
            markError(error.localizedDescription)
            return (false, "Saved. Could not reach Vercel; check the connection.")
        }
    }

    /// Post an event (`GO`, `TRADE_OPEN`, `TRADE_CLOSE`, `GO_SKIP`) with `device: "iphone"`.
    @discardableResult
    func postEvent(type: String, dataJson: String, at: Int64 = Clock.nowMs()) async -> Int? {
        guard client.configured else { return nil }
        let evJson = SyncBridge.shared.eventJson(
            type: type,
            dataJson: dataJson,
            at: at,
            device: SyncClient.device,
            deviceId: client.deviceId
        )
        let envJson = SyncBridge.shared.eventEnvelopeJson(eventJson: evJson)
        guard let body = envJson.data(using: .utf8), body.count <= 4_000 else { return nil }
        do {
            let reply = try await client.post(["action": "event"], json: body)
            let seq = (reply["seq"] as? NSNumber)?.intValue
            if seq != nil { markSuccess() }
            return seq
        } catch {
            markError("postEvent: \(error.localizedDescription)")
            return nil
        }
    }

    /// Poll today's events, advancing the persisted per-day cursor, skipping own `deviceId`, and deduping by `id`.
    func pollEvents(nowMs: Int64 = Clock.nowMs()) async -> [String] {
        guard client.configured else { return [] }
        let day = SyncBridge.shared.dayFor(at: nowMs)
        let lastDay = defaults.string(forKey: Keys.cursorDay)
        let since = (lastDay == day) ? defaults.integer(forKey: Keys.cursorSeq) : 0
        do {
            let reply = try await client.get(["action": "events", "day": day, "since": String(since)])
            guard let rawEvents = reply["events"] as? [Any] else { return [] }
            let me = client.deviceId
            var accepted: [String] = []
            lock.lock()
            if seenDay != day {
                seenIds.removeAll()
                seenDay = day
            }
            for item in rawEvents {
                guard let obj = item as? [String: Any],
                      let data = try? JSONSerialization.data(withJSONObject: obj),
                      let evJson = String(data: data, encoding: .utf8),
                      let id = SyncBridge.shared.eventId(eventJson: evJson) else { continue }
                if !seenIds.insert(id).inserted { continue }
                if SyncBridge.shared.eventDeviceId(eventJson: evJson) == me { continue }
                accepted.append(evJson)
            }
            lock.unlock()
            let next = (reply["next"] as? NSNumber)?.intValue ?? (since + rawEvents.count)
            defaults.set(day, forKey: Keys.cursorDay)
            defaults.set(next, forKey: Keys.cursorSeq)
            markSuccess()
            return accepted
        } catch {
            markError("pollEvents: \(error.localizedDescription)")
            return []
        }
    }

    @discardableResult
    func postPresence(feedLive: Bool, lastTickAt: Int64?, ticks: Int, decisionState: String?, decisionTitle: String?, nowMs: Int64 = Clock.nowMs()) async -> Bool {
        guard client.configured else { return false }
        let feedJson = SyncBridge.shared.feedJson(live: feedLive, lastTickAt: lastTickAt?.kotlin, ticks: Int32(ticks))
        let decisionJson: String? = {
            guard let state = decisionState, let title = decisionTitle else { return nil }
            return SyncBridge.shared.decisionJson(state: state, title: title)
        }()
        let payload = SyncBridge.shared.presenceJson(
            device: SyncClient.device,
            deviceId: client.deviceId,
            at: nowMs,
            feedJson: feedJson,
            decisionJson: decisionJson,
            app: Self.appName
        )
        guard let body = payload.data(using: .utf8) else { return false }
        do {
            _ = try await client.post(["action": "presence"], json: body)
            markSuccess()
            return true
        } catch {
            markError("postPresence: \(error.localizedDescription)")
            return false
        }
    }

    func fetchPresence() async -> PresenceSnapshot? {
        guard client.configured else { return nil }
        do {
            let reply = try await client.get(["action": "presence"])
            let serverNow = (reply["serverNow"] as? NSNumber)?.int64Value ?? Clock.nowMs()
            let snap = PresenceSnapshot(
                mac: parsePeer(reply["mac"], serverNow: serverNow, configured: true),
                phone: parsePeer(reply["phone"], serverNow: serverNow, configured: true),
                iphone: parsePeer(reply["iphone"], serverNow: serverNow, configured: true),
                serverNow: serverNow
            )
            markSuccess()
            return snap
        } catch {
            markError("getPresence: \(error.localizedDescription)")
            return nil
        }
    }

    /// Upload today's ticks once at end of day (`action=ticks`, gzip-base64, max 900 KB).
    @discardableResult
    func uploadTicks(day: String, tickStore: TickStore = .shared, force: Bool = false) async -> Bool {
        guard client.configured else { return false }
        if !force && defaults.string(forKey: Keys.uploadedDay) == day { return true }
        let ticks = tickStore.read(day: day)
        guard !ticks.isEmpty else { return true }
        guard let jsonl = tickStore.rawJSONL(day: day),
              let rawData = jsonl.data(using: .utf8),
              let gz = try? Gzip.gzip(rawData) else {
            markError("gzip failed")
            return false
        }
        let b64 = gz.base64EncodedString()
        guard b64.utf8.count <= 900_000 else {
            markError("ticks too large")
            return false
        }
        let payload = SyncBridge.shared.ticksJson(day: day, count: Int32(ticks.count), gzipBase64: b64)
        guard let body = payload.data(using: .utf8) else { return false }
        do {
            _ = try await client.post(["action": "ticks"], json: body)
            defaults.set(day, forKey: Keys.uploadedDay)
            markSuccess()
            return true
        } catch {
            markError("uploadTicks: \(error.localizedDescription)")
            return false
        }
    }

    private func parsePeer(_ raw: Any?, serverNow: Int64, configured: Bool) -> PeerPresence {
        guard let dict = raw as? [String: Any],
              let data = try? JSONSerialization.data(withJSONObject: dict),
              let json = String(data: data, encoding: .utf8) else {
            return PeerPresence(live: false, offlineSinceIst: nil, configured: configured, lastTickAt: nil, ticks: nil, decisionTitle: nil)
        }
        let live = SyncBridge.shared.isPresenceLive(presenceObjectJson: json, serverNow: serverNow)
        let at = SyncBridge.shared.presenceAt(presenceObjectJson: json).value
        let feed = dict["feed"] as? [String: Any]
        let lastTickAt = (feed?["lastTickAt"] as? NSNumber)?.int64Value
        let ticks = (feed?["ticks"] as? NSNumber)?.intValue
        let dec = dict["decision"] as? [String: Any]
        let decTitle = dec?["title"] as? String
        return PeerPresence(
            live: live,
            offlineSinceIst: live ? nil : at.map { Fmt.clock($0) },
            configured: configured,
            lastTickAt: lastTickAt,
            ticks: ticks,
            decisionTitle: decTitle
        )
    }

    private func markSuccess() {
        defaults.set(Double(Clock.nowMs()), forKey: Keys.lastSyncAt)
        defaults.removeObject(forKey: Keys.lastError)
    }

    private func markError(_ message: String) {
        defaults.set(message, forKey: Keys.lastError)
    }
}
