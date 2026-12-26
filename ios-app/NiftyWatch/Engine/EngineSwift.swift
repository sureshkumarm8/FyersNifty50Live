import Foundation
import NiftyEngine

// Small adapters for the Kotlin types the shared engine exports (KotlinDouble?, KotlinLong?, enums).

extension Optional where Wrapped == KotlinDouble {
    var value: Double? { self?.doubleValue }
}
extension Optional where Wrapped == KotlinLong {
    var value: Int64? { self?.int64Value }
}
extension Optional where Wrapped == KotlinBoolean {
    var value: Bool? { self?.boolValue }
}
extension Double {
    var kotlin: KotlinDouble { KotlinDouble(value: self) }
}
extension Optional where Wrapped == Double {
    var kotlin: KotlinDouble? { self.map { KotlinDouble(value: $0) } }
}
extension Int64 {
    var kotlin: KotlinLong { KotlinLong(value: self) }
}

extension Side {
    var isLong: Bool { name == "LONG" }
    static func from(_ name: String?) -> Side? {
        switch name { case "LONG": return .long_; case "SHORT": return .short_; default: return nil }
    }
}

/// Formatting through the shared Kotlin code, so both phones print numbers identically.
enum Fmt {
    static func inr(_ n: Double?) -> String { AppBridge.shared.fmtIn(n: n.kotlin) }
    static func num(_ d: Double) -> String { AppBridge.shared.num(d: d) }
    static func clock(_ t: Int64, seconds: Bool = false) -> String { AppBridge.shared.istClock(t: t, seconds: seconds) }
    static func dayLabel(_ t: Int64) -> String { AppBridge.shared.istDayLabel(t: t) }
    static func date(_ t: Int64) -> String { AppBridge.shared.istDate(t: t) }
    /// "+12" / "-3": a signed whole or one-decimal number.
    static func signed(_ d: Double) -> String { "\(d >= 0 ? "+" : "")\(num(d))" }
    /// Two decimals with grouping, like the Android "%,.2f".
    static func price(_ d: Double?) -> String {
        guard let d else { return "—" }
        return d.formatted(.number.precision(.fractionLength(2)).grouping(.automatic).locale(Locale(identifier: "en_US")))
    }
}

/// Epoch milliseconds (the engine's clock unit), synced to Paytm/hub HTTP `Date` headers.
enum Clock {
    static func nowMs() -> Int64 { ExchangeClock.shared.nowMs() }
}
