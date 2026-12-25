import Foundation
import NiftyEngine

/**
 * PAYTM MONEY — login and live quotes, READ ONLY (port of Android `data/Paytm.kt`).
 *
 * Login: the user types their OTP and passcode on Paytm's own page inside a WKWebView.
 * The requestToken from Paytm's final redirect is exchanged through the app's Vercel/Mac endpoint
 * (`/api/paytm-generate`), which holds the API secret.
 *
 * Safety: ONLY `readAccessToken` is kept (in the Keychain with day + expiry). Order-capable tokens
 * are discarded immediately. Never logs tokens or page contents.
 */
final class Paytm: @unchecked Sendable {
    static let shared = Paytm()
    static let apiBase = "https://developer.paytmmoney.com"

    /// Hosts for Paytm's interactive login steps — never intercept requestToken on these pages.
    static let loginHosts: Set<String> = [
        "login.paytmmoney.com",
        "passcode.paytmmoney.com",
        "accounts.paytmmoney.com"
    ]

    /// Desktop Chrome (macOS) UA: Paytm's passcode step fails under mobile WebView UAs (same fix as Android).
    static let desktopUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    struct Session: Codable, Equatable {
        let readToken: String
        let day: String
        let savedAt: Int64
        let expiresAt: Int64?
    }

    struct Quote: Sendable {
        let id: String
        let last: Double
        let open: Double?
        let oi: Double?
        let found: Bool
    }

    enum PaytmError: Error, LocalizedError {
        case notLoggedIn
        case expired(Int)
        case http(Int, String)
        case badResponse(String)

        var errorDescription: String? {
            switch self {
            case .notLoggedIn: return "Not logged in to Paytm"
            case .expired(let code): return "Paytm login expired (HTTP \(code))"
            case .http(let code, let msg): return "Paytm HTTP \(code): \(msg)"
            case .badResponse(let msg): return msg
            }
        }
    }

    private let keyName: String
    private let lock = NSLock()
    private var _session: Session?
    private var _expired: Bool = false

    init(keyName: String = "paytmSession") {
        self.keyName = keyName
        self._session = Self.loadFromKeychain(keyName: keyName)
    }

    var session: Session? {
        lock.lock(); defer { lock.unlock() }
        return _session
    }

    var expired: Bool {
        lock.lock(); defer { lock.unlock() }
        return _expired
    }

    func reload() {
        let loaded = Self.loadFromKeychain(keyName: keyName)
        lock.lock()
        _session = loaded
        lock.unlock()
    }

    func loggedInToday(nowMs: Int64 = Clock.nowMs()) -> Bool {
        lock.lock()
        let s = _session
        let exp = _expired
        lock.unlock()
        guard let s, !exp else { return false }
        if s.day != AppBridge.shared.istDate(t: nowMs) { return false }
        if let expiresAt = s.expiresAt, nowMs >= expiresAt { return false }
        return !s.readToken.isEmpty
    }

    func save(readToken: String, nowMs: Int64 = Clock.nowMs(), expiresAt: Int64? = nil) {
        let day = AppBridge.shared.istDate(t: nowMs)
        let expiry = expiresAt ?? (nowMs + 24 * 60 * 60 * 1000)
        let s = Session(readToken: readToken, day: day, savedAt: nowMs, expiresAt: expiry)
        if let data = try? JSONEncoder().encode(s), let str = String(data: data, encoding: .utf8) {
            Keychain.set(str, for: keyName)
        }
        lock.lock()
        _session = s
        _expired = false
        lock.unlock()
    }

    func logout() {
        Keychain.remove(keyName)
        lock.lock()
        _session = nil
        _expired = false
        lock.unlock()
    }

    func markExpired() {
        lock.lock()
        _expired = true
        lock.unlock()
    }

    /// Extract the merchant `requestToken` from Paytm's final redirect URL (never from Paytm login hosts).
    static func extractRequestToken(from urlString: String) -> String? {
        guard let comps = URLComponents(string: urlString) else {
            return extractTokenRegex(from: urlString)
        }
        let host = (comps.host ?? "").lowercased()
        if loginHosts.contains(host) { return nil }
        return extractTokenRegex(from: urlString)
    }

    private static func extractTokenRegex(from urlString: String) -> String? {
        guard let regex = try? NSRegularExpression(pattern: "[?&#]requestToken=([^&#]+)", options: [.caseInsensitive]) else {
            return nil
        }
        let ns = urlString as NSString
        guard let match = regex.firstMatch(in: urlString, range: NSRange(location: 0, length: ns.length)),
              match.numberOfRanges >= 2 else { return nil }
        let raw = ns.substring(with: match.range(at: 1))
        return raw.removingPercentEncoding ?? raw
    }

    /// Step 1: ask the server endpoint for Paytm's login URL.
    func initLogin(webBase: String) async throws -> (sessionId: String, loginUrl: URL) {
        let base = webBase.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let url = URL(string: "\(base)/api/paytm-generate") else {
            throw PaytmError.badResponse("Invalid web base URL")
        }
        let resp = try await Net.postJSON(url: url, json: #"{"action":"init-session"}"#)
        guard let obj = Self.parseObject(resp.body) else {
            throw PaytmError.badResponse("Unexpected reply (HTTP \(resp.code))")
        }
        guard let loginUrlStr = obj["loginUrl"] as? String, let loginUrl = URL(string: loginUrlStr) else {
            let err = (obj["error"] as? String) ?? "No login URL (HTTP \(resp.code))"
            throw PaytmError.badResponse(err)
        }
        let sessionId = (obj["sessionId"] as? String) ?? ""
        return (sessionId, loginUrl)
    }

    /// Step 2: exchange the requestToken through the server endpoint; store ONLY `readAccessToken`.
    func completeLogin(webBase: String, sessionId: String, requestToken: String) async throws {
        let base = webBase.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let url = URL(string: "\(base)/api/paytm-generate") else {
            throw PaytmError.badResponse("Invalid web base URL")
        }
        let payload: [String: String] = [
            "action": "complete-auth",
            "sessionId": sessionId,
            "requestToken": requestToken
        ]
        let bodyData = try JSONSerialization.data(withJSONObject: payload)
        let bodyStr = String(data: bodyData, encoding: .utf8) ?? "{}"
        let resp = try await Net.postJSON(url: url, json: bodyStr)
        guard let obj = Self.parseObject(resp.body) else {
            throw PaytmError.badResponse("Unexpected reply (HTTP \(resp.code))")
        }
        let tokens = (obj["tokens"] as? [String: Any]) ?? obj
        guard let readToken = tokens["readAccessToken"] as? String, !readToken.isEmpty else {
            let err = (obj["error"] as? String) ?? "No read token in the reply (HTTP \(resp.code))"
            let details = obj["details"] as? String
            let combined = [err, details].compactMap { $0 }.joined(separator: ": ")
            throw PaytmError.badResponse(combined)
        }
        let now = Clock.nowMs()
        let expiresAt = Self.expiryEpochMs(from: obj["expiresAt"] as? String, fallbackNow: now)
        save(readToken: readToken, nowMs: now, expiresAt: expiresAt)
    }

    /// Live quotes, mode FULL. `prefs` like "NSE:13:INDEX", "NSE:3351:EQUITY", "NSE:55328:INDEX_OPT".
    func quotes(prefs: [String]) async throws -> [Quote] {
        guard let token = session?.readToken, !token.isEmpty else { throw PaytmError.notLoggedIn }
        var comps = URLComponents(string: "\(Self.apiBase)/data/v1/price/live")!
        comps.queryItems = [
            URLQueryItem(name: "mode", value: "FULL"),
            URLQueryItem(name: "pref", value: prefs.joined(separator: ","))
        ]
        guard let url = comps.url else { throw PaytmError.badResponse("Invalid quote URL") }
        let resp = try await Net.get(url: url, headers: ["x-jwt-token": token])
        if resp.code == 401 || resp.code == 403 {
            markExpired()
            throw PaytmError.expired(resp.code)
        }
        if resp.code >= 400 {
            throw PaytmError.http(resp.code, String(resp.body.prefix(120)))
        }
        return Self.parseQuotes(json: resp.body)
    }

    static func parseQuotes(json: String) -> [Quote] {
        guard let obj = parseObject(json), let data = obj["data"] as? [[String: Any]] else { return [] }
        return data.map { q in
            let id = stringValue(q["security_id"]) ?? ""
            let last = doubleValue(q["last_price"]) ?? doubleValue(q["lp"]) ?? .nan
            let ohlc = q["ohlc"] as? [String: Any]
            let open = ohlc.flatMap { doubleValue($0["open"]) }
            let oi = doubleValue(q["oi"])
            let foundRaw = stringValue(q["found"])
            let found = (q["found"] as? Bool) ?? (foundRaw != "false")
            return Quote(id: id, last: last, open: open, oi: oi, found: found)
        }
    }

    private static func parseObject(_ text: String) -> [String: Any]? {
        guard let data = text.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    private static func doubleValue(_ any: Any?) -> Double? {
        if let d = any as? Double { return d }
        if let n = any as? NSNumber { return n.doubleValue }
        if let s = any as? String { return Double(s) }
        return nil
    }

    private static func stringValue(_ any: Any?) -> String? {
        if let s = any as? String { return s }
        if let n = any as? NSNumber { return n.stringValue }
        return nil
    }

    private static func expiryEpochMs(from iso: String?, fallbackNow: Int64) -> Int64 {
        if let iso {
            let f = ISO8601DateFormatter()
            f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let d = f.date(from: iso) { return Int64((d.timeIntervalSince1970 * 1000).rounded()) }
            f.formatOptions = [.withInternetDateTime]
            if let d = f.date(from: iso) { return Int64((d.timeIntervalSince1970 * 1000).rounded()) }
        }
        return fallbackNow + 24 * 60 * 60 * 1000
    }

    private static func loadFromKeychain(keyName: String) -> Session? {
        guard let raw = Keychain.get(keyName), let data = raw.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(Session.self, from: data)
    }
}
