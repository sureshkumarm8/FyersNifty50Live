import Foundation

/// Exchange-synced clock (port of Android `data/Net.kt` `Clock`).
/// Every Paytm/hub HTTP response carries a `Date` header (1-second resolution, so true server time
/// averages +500 ms after the header). Taking the median offset of recent fast samples keeps the
/// 3-minute GO window and 1-minute bar boundaries aligned even if the iPhone clock drifts.
final class ExchangeClock: @unchecked Sendable {
    static let shared = ExchangeClock()

    private let lock = NSLock()
    private var samples: [Int64] = []
    private(set) var offsetMs: Int64 = 0
    private(set) var synced: Bool = false

    func sample(serverDateMs: Int64, sentMs: Int64, recvMs: Int64) {
        guard recvMs - sentMs <= 5_000, recvMs >= sentMs else { return }
        let sample = serverDateMs + 500 - (sentMs + recvMs) / 2
        lock.lock()
        samples.append(sample)
        if samples.count > 15 { samples.removeFirst(samples.count - 15) }
        let sorted = samples.sorted()
        offsetMs = sorted[sorted.count / 2]
        synced = true
        lock.unlock()
    }

    func reset() {
        lock.lock()
        samples.removeAll()
        offsetMs = 0
        synced = false
        lock.unlock()
    }

    func nowMs() -> Int64 {
        let local = Int64((Date().timeIntervalSince1970 * 1000).rounded())
        lock.lock()
        let off = offsetMs
        lock.unlock()
        return local + off
    }

    static func parseHttpDate(_ value: String?) -> Int64? {
        guard let value, !value.isEmpty else { return nil }
        let df = DateFormatter()
        df.locale = Locale(identifier: "en_US_POSIX")
        df.timeZone = TimeZone(secondsFromGMT: 0)
        for fmt in ["EEE, dd MMM yyyy HH:mm:ss zzz", "EEEE, dd-MMM-yy HH:mm:ss zzz", "EEE MMM d HH:mm:ss yyyy"] {
            df.dateFormat = fmt
            if let d = df.date(from: value) {
                return Int64((d.timeIntervalSince1970 * 1000).rounded())
            }
        }
        return nil
    }
}

/// Minimal async HTTP helper that automatically samples `Date` headers into `ExchangeClock`.
enum Net {
    struct Response: Sendable {
        let code: Int
        let body: String
        let serverDateMs: Int64?
    }

    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15
        c.timeoutIntervalForResource = 30
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    static func get(
        url: URL,
        headers: [String: String] = [:],
        timeout: TimeInterval = 15,
        session: URLSession = Net.session
    ) async throws -> Response {
        try await call(method: "GET", url: url, headers: headers, body: nil, timeout: timeout, session: session)
    }

    static func postJSON(
        url: URL,
        json: String,
        headers: [String: String] = [:],
        timeout: TimeInterval = 20,
        session: URLSession = Net.session
    ) async throws -> Response {
        var h = headers
        h["Content-Type"] = "application/json"
        return try await call(method: "POST", url: url, headers: h, body: Data(json.utf8), timeout: timeout, session: session)
    }

    private static func call(
        method: String,
        url: URL,
        headers: [String: String],
        body: Data?,
        timeout: TimeInterval,
        session: URLSession
    ) async throws -> Response {
        var req = URLRequest(url: url, timeoutInterval: timeout)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        for (k, v) in headers { req.setValue(v, forHTTPHeaderField: k) }
        if let body { req.httpBody = body }

        let sent = Int64((Date().timeIntervalSince1970 * 1000).rounded())
        let (data, resp) = try await session.data(for: req)
        let recv = Int64((Date().timeIntervalSince1970 * 1000).rounded())

        let http = resp as? HTTPURLResponse
        let code = http?.statusCode ?? 0
        let dateStr = http?.value(forHTTPHeaderField: "Date")
        let serverDateMs = ExchangeClock.parseHttpDate(dateStr)
        if let serverDateMs {
            ExchangeClock.shared.sample(serverDateMs: serverDateMs, sentMs: sent, recvMs: recv)
        }
        let text = String(data: data, encoding: .utf8) ?? ""
        return Response(code: code, body: text, serverDateMs: serverDateMs)
    }
}
