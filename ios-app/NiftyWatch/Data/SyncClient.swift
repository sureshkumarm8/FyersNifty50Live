import Foundation

/**
 * HTTP client for the device-sync hub (SYNC_PROTOCOL.md): Vercel `/api/ops-remote`, header `x-ops-key`.
 * The iPhone is `device: "iphone"` (protocol v1.2). This is the transport only; the sync loop
 * (events, presence, merge rules via the shared SyncWire) is built on top of it.
 */
final class SyncClient: @unchecked Sendable {
    static let shared = SyncClient()
    static let base = URL(string: "https://fyers-nifty50-live.vercel.app/api/ops-remote")!
    static let device = "iphone"
    private static let keyName = "opsPushKey"
    private let session: URLSession

    init(session: URLSession = SyncClient.makeSession()) { self.session = session }

    static func makeSession() -> URLSession {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }

    // MARK: key + device id

    var configured: Bool { !(Keychain.get(Self.keyName) ?? "").isEmpty }
    func setKey(_ key: String) -> Bool {
        let k = key.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !k.isEmpty else { return false }
        return Keychain.set(k, for: Self.keyName)
    }
    func clearKey() { Keychain.remove(Self.keyName) }

    /// A random id saved once, so this phone ignores its own events (merge rule: skip own deviceId).
    var deviceId: String {
        if let id = UserDefaults.standard.string(forKey: "deviceId") { return id }
        let id = "ios-" + UUID().uuidString.lowercased()
        UserDefaults.standard.set(id, forKey: "deviceId")
        return id
    }

    // MARK: transport

    enum SyncError: Error, LocalizedError {
        case notConfigured, http(Int, String), badReply
        var errorDescription: String? {
            switch self {
            case .notConfigured: return "Sync key not set"
            case .http(let code, let msg): return code == 401 ? "Wrong sync key" : "Server \(code): \(msg)"
            case .badReply: return "Unexpected reply"
            }
        }
    }

    /// GET ?<query> → the JSON object reply.
    func get(_ query: [String: String]) async throws -> [String: Any] {
        try await call("GET", query, body: nil)
    }

    /// POST ?<query> with a JSON body → the JSON object reply.
    func post(_ query: [String: String], json body: Data) async throws -> [String: Any] {
        try await call("POST", query, body: body)
    }

    private func call(_ method: String, _ query: [String: String], body: Data?) async throws -> [String: Any] {
        guard let key = Keychain.get(Self.keyName), !key.isEmpty else { throw SyncError.notConfigured }
        var comps = URLComponents(url: Self.base, resolvingAgainstBaseURL: false)!
        comps.queryItems = query.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        var req = URLRequest(url: comps.url!)
        req.httpMethod = method
        req.setValue(key, forHTTPHeaderField: "x-ops-key")
        if let body { req.httpBody = body; req.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        let (data, resp) = try await session.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        guard (200..<300).contains(code) else { throw SyncError.http(code, (obj?["error"] as? String) ?? "") }
        guard let obj else { throw SyncError.badReply }
        return obj
    }

    /// Check the key against the hub (presence GET is cheap and needs the key).
    func verify() async -> Result<Void, Error> {
        do { _ = try await get(["action": "presence"]); return .success(()) } catch { return .failure(error) }
    }

    /// A Mac report (premarket, eod, journal, brief, go, review, health, paper) as raw JSON text of the
    /// `report` object, or nil when the hub has none. Parse it with the shared AgentReports code.
    func reportJSON(_ name: String) async throws -> String? {
        let reply = try await get(["action": "report", "name": name])
        guard let report = reply["report"], !(report is NSNull) else { return nil }
        let data = try JSONSerialization.data(withJSONObject: report)
        return String(data: data, encoding: .utf8)
    }
}
