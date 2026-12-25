import SwiftUI

@main
struct NiftyWatchApp: App {
    @StateObject private var model = WatchModel.shared

    var body: some Scene {
        WindowGroup {
            AppShell()
                .environmentObject(model)
                .preferredColorScheme(.dark)
                .tint(Ink.go)
                .task { DevLaunch.apply(model) }
        }
    }
}

/// Test hooks, as the Android intent extras: `-replay 2026-12-24 -jumpToGo YES -speed 1 -dest decision`.
enum DevLaunch {
    @MainActor static func apply(_ model: WatchModel) {
        let d = UserDefaults.standard
        if let dest = d.string(forKey: "dest") { UserDefaults.standard.set(dest, forKey: "launchDest") }
        guard let day = d.string(forKey: "replay"), model.replayDays.contains(day) else { return }
        let speed = d.integer(forKey: "speed")
        model.startReplay(day: day, speed: speed > 0 ? speed : 30, jumpToGo: d.bool(forKey: "jumpToGo"))
    }
}
