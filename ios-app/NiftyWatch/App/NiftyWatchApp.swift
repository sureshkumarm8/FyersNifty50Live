import SwiftUI

@main
struct NiftyWatchApp: App {
    @StateObject private var model = WatchModel.shared
    @Environment(\.scenePhase) private var scenePhase

    init() {
        AlertRouter.shared.configure(model: WatchModel.shared)
        LiveWatch.shared.configure(model: WatchModel.shared)
        LiveWatch.shared.registerBackgroundTask()
    }

    var body: some Scene {
        WindowGroup {
            AppShell()
                .environmentObject(model)
                .preferredColorScheme(.dark)
                .tint(Ink.go)
                .task {
                    DevLaunch.apply(model)
                    if !model.ui.isReplay {
                        LiveWatch.shared.onAppActive()
                    }
                }
                .onChange(of: scenePhase) { _, phase in
                    switch phase {
                    case .active:
                        Task { await AlertRouter.shared.refreshAuthorization() }
                        if !model.ui.isReplay {
                            LiveWatch.shared.onAppActive()
                        }
                    case .background:
                        LiveWatch.shared.onAppBackground()
                    default:
                        break
                    }
                }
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
