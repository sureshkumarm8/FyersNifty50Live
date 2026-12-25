import Foundation
import NiftyEngine

/// Nifty 50 constituent IDs (bundled `nifty50.json`, same 48 stocks as Android & web app).
enum Stocks {
    private static let lock = NSLock()
    private static var cached: [String] = []

    static func ids() -> [String] {
        lock.lock()
        if !cached.isEmpty {
            let out = cached
            lock.unlock()
            return out
        }
        lock.unlock()

        guard let url = Bundle.main.url(forResource: "nifty50", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let arr = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            return []
        }
        let ids = arr.compactMap { $0["id"] as? String }
        lock.lock()
        cached = ids
        lock.unlock()
        return ids
    }
}

/// Weekly NIFTY option contracts parsed from Paytm's public scrip master CSV (port of Android `Options`).
final class OptionsCatalog: @unchecked Sendable {
    static let shared = OptionsCatalog()
    static let scripMasterURL = URL(string: "https://developer.paytmmoney.com/data/v1/scrips/option_security_master.csv")!

    struct Contract: Codable, Equatable, Sendable {
        let id: String
        let strike: Double
        let ce: Bool
    }

    private let lock = NSLock()
    private let cacheURL: URL
    private(set) var expiry: String?
    private var contracts: [Contract] = []

    init(cacheURL: URL? = nil) {
        if let cacheURL {
            self.cacheURL = cacheURL
        } else {
            let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            self.cacheURL = dir.appendingPathComponent("options-cache.json")
        }
    }

    var count: Int {
        lock.lock(); defer { lock.unlock() }
        return contracts.count
    }

    func ensure(nowMs: Int64) async throws {
        let today = AppBridge.shared.istDate(t: nowMs)
        lock.lock()
        if !contracts.isEmpty, let exp = expiry, exp >= today {
            lock.unlock()
            return
        }
        lock.unlock()

        if loadCache(today: today) { return }
        try await download(today: today)
    }

    private func loadCache(today: String) -> Bool {
        guard let data = try? Data(contentsOf: cacheURL),
              let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let day = obj["day"] as? String, day == today,
              let exp = obj["expiry"] as? String, exp >= today,
              let raw = obj["c"] as? [[Any]] else {
            return false
        }
        let parsed: [Contract] = raw.compactMap { row in
            guard row.count >= 3,
                  let id = row[0] as? String,
                  let strike = (row[1] as? NSNumber)?.doubleValue,
                  let cp = row[2] as? String else { return nil }
            return Contract(id: id, strike: strike, ce: cp == "C")
        }
        guard !parsed.isEmpty else { return false }
        lock.lock()
        expiry = exp
        contracts = parsed
        lock.unlock()
        return true
    }

    private func download(today: String) async throws {
        let (data, resp) = try await URLSession.shared.data(from: Self.scripMasterURL)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code), let csv = String(data: data, encoding: .utf8) else {
            throw NSError(domain: "OptionsCatalog", code: code, userInfo: [NSLocalizedDescriptionKey: "Failed to download option scrip master (HTTP \(code))"])
        }
        let (exp, list) = Self.parseCSV(csv, today: today)
        guard let exp, !list.isEmpty else {
            throw NSError(domain: "OptionsCatalog", code: -1, userInfo: [NSLocalizedDescriptionKey: "No NIFTY options found in the scrip master"])
        }
        lock.lock()
        expiry = exp
        contracts = list
        lock.unlock()
        saveCache(today: today, expiry: exp, contracts: list)
    }

    /// Parse Paytm's quoted CSV by header names (matching Android `Market.kt` `Options.download`).
    static func parseCSV(_ csv: String, today: String) -> (expiry: String?, contracts: [Contract]) {
        var byExpiry: [String: [Contract]] = [:]
        var headerIndex: [String: Int]?

        csv.enumerateLines { line, _ in
            if line.isEmpty { return }
            let cols = line.components(separatedBy: "\",\"").map { $0.trimmingCharacters(in: CharacterSet(charactersIn: "\"")) }
            guard let idx = headerIndex else {
                var map: [String: Int] = [:]
                for (i, name) in cols.enumerated() { map[name] = i }
                headerIndex = map
                return
            }
            let symIdx = idx["symbol"] ?? 1
            let exchIdx = idx["exchange"] ?? 8
            let expIdx = idx["expiry_date"] ?? 11
            let strikeIdx = idx["strike_price"] ?? 12
            guard symIdx < cols.count, exchIdx < cols.count, expIdx < cols.count, strikeIdx < cols.count else { return }

            let sym = cols[symIdx]
            guard sym.hasPrefix("NIFTY-") else { return }
            guard cols[exchIdx] == "NSE" else { return }
            let exp = String(cols[expIdx].prefix(10))
            guard exp >= today else { return }
            guard let strike = Double(cols[strikeIdx]) else { return }
            let ce = sym.hasSuffix("-CE")
            guard ce || sym.hasSuffix("-PE") else { return }
            byExpiry[exp, default: []].append(Contract(id: cols[0], strike: strike, ce: ce))
        }

        guard let nearest = byExpiry.keys.min() else { return (nil, []) }
        let sorted = (byExpiry[nearest] ?? []).sorted { $0.strike < $1.strike }
        return (nearest, sorted)
    }

    private func saveCache(today: String, expiry: String, contracts: [Contract]) {
        let dir = cacheURL.deletingLastPathComponent()
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let rows: [[Any]] = contracts.map { [$0.id, $0.strike, $0.ce ? "C" : "P"] }
        let obj: [String: Any] = ["day": today, "expiry": expiry, "c": rows]
        if let data = try? JSONSerialization.data(withJSONObject: obj) {
            try? data.write(to: cacheURL, options: .atomic)
        }
    }

    /// ATM ± 20 strikes (± 1000 pts), as the web app and Android fetch.
    func around(spot: Double) -> [Contract] {
        let atm = (spot / 50.0).rounded() * 50.0
        lock.lock()
        let snapshot = contracts
        lock.unlock()
        return snapshot.filter { abs($0.strike - atm) <= 1000.0 }
    }
}

/// Exact port of Android `Market.kt` `oiLadder`: `"strike:putOI/callOI;..."` in lakh to 1 decimal
/// (half-up rounding via `NSDecimalNumber`, matching Java `BigDecimal.RoundingMode.HALF_UP`).
enum OiLadder {
    static func build(
        rows: [(OptionsCatalog.Contract, Double?)],
        spot: Double,
        reach: Double = 500.0,
        step: Double = 50.0
    ) -> String {
        var byStrike: [Double: (put: Double, call: Double)] = [:]
        for (c, oi) in rows {
            var cur = byStrike[c.strike] ?? (0, 0)
            if c.ce { cur.call += oi ?? 0 } else { cur.put += oi ?? 0 }
            byStrike[c.strike] = cur
        }
        let atm = (spot / step).rounded() * step
        let handler = NSDecimalNumberHandler(
            roundingMode: .plain,
            scale: 1,
            raiseOnExactness: false,
            raiseOnOverflow: false,
            raiseOnUnderflow: false,
            raiseOnDivideByZero: false
        )
        func lakh(_ v: Double) -> String {
            let scaled = NSDecimalNumber(value: v / 100_000.0).rounding(accordingToBehavior: handler)
            return String(format: "%.1f", scaled.doubleValue)
        }
        func strikeText(_ s: Double) -> String {
            s == floor(s) ? String(Int64(s)) : String(s)
        }
        return byStrike.keys
            .filter { abs($0 - atm) <= reach }
            .sorted()
            .map { strike in
                let pair = byStrike[strike]!
                return "\(strikeText(strike)):\(lakh(pair.put))/\(lakh(pair.call))"
            }
            .joined(separator: ";")
    }
}

/// ONE READING: Nifty + 48 stocks (breadth) + ATM ± 1000 options (OI ladder).
/// Mirrors Android `LiveFeed.read(ctx)`.
enum LiveFeed {
    struct Result: Sendable {
        let tick: Tick?
        let error: String?
        let ms: Int64
    }

    static func read(
        paytm: Paytm = .shared,
        options: OptionsCatalog = .shared,
        stockIds: [String]? = nil
    ) async -> Result {
        let started = Int64((Date().timeIntervalSince1970 * 1000).rounded())
        do {
            let now = Clock.nowMs()
            try await options.ensure(nowMs: now)
            let ids = stockIds ?? Stocks.ids()
            let prefs = ["NSE:13:INDEX"] + ids.map { "NSE:\($0):EQUITY" }
            let base = try await paytm.quotes(prefs: prefs)
            guard let idx = base.first(where: { $0.id == "13" }) else {
                throw Paytm.PaytmError.badResponse("No Nifty quote")
            }
            let spot = idx.last
            guard spot > 0, spot.isFinite else {
                throw Paytm.PaytmError.badResponse("Nifty price missing")
            }
            var adv = 0
            var dec = 0
            for q in base where q.id != "13" && q.found {
                guard let op = q.open, op > 0, q.last > 0 else { continue }
                if q.last > op { adv += 1 } else if q.last < op { dec += 1 }
            }
            let opts = options.around(spot: spot)
            let oq: [String: Paytm.Quote]
            if opts.isEmpty {
                oq = [:]
            } else {
                let optQuotes = try await paytm.quotes(prefs: opts.map { "NSE:\($0.id):INDEX_OPT" })
                oq = Dictionary(uniqueKeysWithValues: optQuotes.map { ($0.id, $0) })
            }
            let ladderRaw = oq.isEmpty ? "" : OiLadder.build(rows: opts.map { ($0, oq[$0.id]?.oi) }, spot: spot)
            let ladder: String? = ladderRaw.isEmpty ? nil : ladderRaw
            let openVal: Double? = (idx.open.flatMap { $0 > 0 && AppBridge.shared.istMinutes(t: now) >= 9 * 60 + 15 ? $0 : nil })
            let tick = Tick(
                t: now,
                spot: spot,
                oiLadder: ladder,
                open: openVal.kotlin,
                adv: Double(adv).kotlin,
                dec: Double(dec).kotlin
            )
            let elapsed = Int64((Date().timeIntervalSince1970 * 1000).rounded()) - started
            return Result(tick: tick, error: nil, ms: elapsed)
        } catch {
            let elapsed = Int64((Date().timeIntervalSince1970 * 1000).rounded()) - started
            return Result(tick: nil, error: error.localizedDescription, ms: elapsed)
        }
    }
}
