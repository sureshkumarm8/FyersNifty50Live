import Foundation
import Combine

/// Non-secret app settings stored in UserDefaults.
/// Secrets (sync key, Paytm token) live exclusively in the Keychain.
@MainActor
final class Preferences: ObservableObject {
    static let shared = Preferences()
    static let defaultWebBase = "https://fyers-nifty50-live.vercel.app"

    private let defaults: UserDefaults

    @Published var webBase: String {
        didSet { defaults.set(webBase, forKey: Keys.webBase) }
    }
    /// Keep the screen awake while live watching (ideal on a charging stand / desk).
    @Published var deskMode: Bool {
        didSet { defaults.set(deskMode, forKey: Keys.deskMode) }
    }
    /// Automatically start live watching when the app is active 09:00–15:35 IST on a trading day with a valid token.
    @Published var autoStart: Bool {
        didSet { defaults.set(autoStart, forKey: Keys.autoStart) }
    }
    @Published var focusMode: Bool {
        didSet { defaults.set(focusMode, forKey: Keys.focusMode) }
    }

    private enum Keys {
        static let webBase = "pref.webBase"
        static let deskMode = "pref.deskMode"
        static let autoStart = "pref.autoStart"
        static let focusMode = "pref.focusMode"
    }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        let savedBase = defaults.string(forKey: Keys.webBase)?.trimmingCharacters(in: .whitespacesAndNewlines)
        self.webBase = (savedBase?.isEmpty == false) ? savedBase! : Self.defaultWebBase
        self.deskMode = defaults.object(forKey: Keys.deskMode) as? Bool ?? false
        self.autoStart = defaults.object(forKey: Keys.autoStart) as? Bool ?? true
        self.focusMode = defaults.object(forKey: Keys.focusMode) as? Bool ?? true
    }

    var normalizedWebBase: String {
        let trimmed = webBase.trimmingCharacters(in: .whitespacesAndNewlines)
        let base = trimmed.isEmpty ? Self.defaultWebBase : trimmed
        return base.hasSuffix("/") ? String(base.dropLast()) : base
    }
}
