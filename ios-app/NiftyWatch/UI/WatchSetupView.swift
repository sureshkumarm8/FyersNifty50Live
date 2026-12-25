import SwiftUI
import UIKit
import NiftyEngine

/// Watch setup screen — iOS self-check, start/stop live watching, Desk mode, honest background note.
struct WatchSetupView: View {
    @EnvironmentObject var model: WatchModel
    @ObservedObject private var live = LiveWatch.shared
    @ObservedObject private var alerts = AlertRouter.shared
    @ObservedObject private var prefs = Preferences.shared
    @Environment(\.openURL) private var openURL

    let openLogin: () -> Void
    let openSettings: () -> Void

    @State private var bgAvailable: Bool = UIApplication.shared.backgroundRefreshStatus == .available
    @State private var feedTestText: String?
    @State private var testingFeed = false
    @State private var testAlertQueued = false
    @State private var tick = 0

    var body: some View {
        let _ = tick
        let now = Clock.nowMs()
        let items = IosSelfCheck.evaluate(.init(
            notificationsAllowed: alerts.notificationsAllowed,
            authorizationDetermined: alerts.authorizationStatus != .notDetermined,
            timeSensitiveAllowed: alerts.timeSensitiveAllowed,
            backgroundRefreshAvailable: bgAvailable,
            paytmTokenPresent: Paytm.shared.session != nil,
            paytmTokenValidToday: Paytm.shared.loggedInToday(nowMs: now),
            paytmTokenExpired: Paytm.shared.expired,
            paytmSavedAtMs: Paytm.shared.session?.savedAt,
            isTradingSession: TradingCalendar.shared.isLiveFeedWindow(epochMs: now),
            lastTickAtMs: model.ui.lastLiveTickAtMs,
            nowMs: now,
            syncConfigured: SyncService.shared.configured,
            lastSyncAtMs: SyncService.shared.lastSyncAtMs,
            lastSyncError: SyncService.shared.lastError
        ))

        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Do these once; then each morning only the Paytm login.")
                    .font(.subheadline)
                    .foregroundStyle(Ink.muted)

                // Honest iOS background note
                CardBox(border: Ink.done.opacity(0.4)) {
                    LabelText("IPHONE BACKGROUND BEHAVIOUR", color: Ink.done)
                    Text("iOS suspends apps in the background. When the market is open, a background refresh task catches up whenever iOS grants time and raises the GO alert if still inside its 3-minute window. For reliable background alarms on iPhone, rely on the Mac/Android GO via sync plus the web push (Today's Decision PWA), or keep Desk mode on at your desk.")
                        .font(.footnote)
                        .foregroundStyle(Ink.text.opacity(0.86))
                }

                // Auto-start & Desk mode toggles
                CardBox {
                    Toggle(isOn: $prefs.autoStart) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Auto-start 09:00–15:35 IST").font(.headline).foregroundStyle(Ink.text)
                            Text("Starts live watching automatically while the app is active on NSE trading days with a valid Paytm token.")
                                .font(.caption).foregroundStyle(Ink.muted)
                        }
                    }.tint(Ink.go)
                    Divider().overlay(Ink.line)
                    Toggle(isOn: $prefs.deskMode) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Desk mode").font(.headline).foregroundStyle(Ink.text)
                            Text("Keeps the screen awake while live watching (for a stand or charger).")
                                .font(.caption).foregroundStyle(Ink.muted)
                        }
                    }
                    .tint(Ink.go)
                    .onChange(of: prefs.deskMode) { _, _ in live.applyDeskMode() }
                }

                // Self-check rows
                ForEach(Array(items.enumerated()), id: \.element.id) { idx, item in
                    SetupStepRow(
                        number: idx + 1,
                        title: item.title,
                        detail: item.detail,
                        ok: item.ok,
                        warnOnly: item.warnOnly,
                        actionLabel: item.fixLabel
                    ) {
                        if let fix = item.fix { handleFix(fix) }
                    }
                }

                // Test notification
                SetupStepRow(
                    number: items.count + 1,
                    title: "Test the GO alert",
                    detail: testAlertQueued ? "Scheduled — arrives in 3 seconds." : "Sends a test notification in 3 s. Lock the phone to preview it.",
                    ok: nil,
                    warnOnly: false,
                    actionLabel: "Test"
                ) {
                    testAlertQueued = true
                    Task {
                        if !alerts.notificationsAllowed { _ = await alerts.requestAuthorization() }
                        await alerts.sendTestNotification(afterSeconds: 3)
                        try? await Task.sleep(nanoseconds: 4_000_000_000)
                        testAlertQueued = false
                    }
                }

                // Test live feed
                let loggedIn = Paytm.shared.loggedInToday(nowMs: now)
                SetupStepRow(
                    number: items.count + 2,
                    title: "Test the live feed",
                    detail: feedTestText ?? (loggedIn ? "One reading from Paytm now" : "Log in to Paytm first"),
                    ok: nil,
                    warnOnly: false,
                    actionLabel: testingFeed ? "…" : "Read",
                    enabled: loggedIn && !testingFeed
                ) {
                    testingFeed = true
                    feedTestText = "Reading…"
                    Task {
                        let r = await LiveFeed.read()
                        if let tk = r.tick {
                            let strikes = tk.oiLadder?.split(separator: ";").count ?? 0
                            let exp = OptionsCatalog.shared.expiry ?? "—"
                            let clk = ExchangeClock.shared.synced ? "\(ExchangeClock.shared.offsetMs) ms" : "not synced"
                            feedTestText = "Nifty \(Fmt.inr(tk.spot)) · \(Int(tk.adv.value ?? 0)) up / \(Int(tk.dec.value ?? 0)) down · \(strikes) strikes · exp \(exp) · \(r.ms) ms · clock \(clk)"
                        } else {
                            feedTestText = "Failed: \(r.error ?? "unknown error")"
                        }
                        testingFeed = false
                    }
                }

                // Live start / stop button
                Button {
                    if live.running { live.stop() } else { live.start() }
                } label: {
                    Text(live.running ? "Stop watching" : "Start watching")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(Ink.bg)
                        .frame(maxWidth: .infinity, minHeight: 54)
                }
                .buttonStyle(.borderedProminent)
                .tint(live.running ? Ink.stop : Ink.go)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .padding(.top, 4)

                Text(
                    live.running
                        ? "Watching. \(model.ui.liveStatus)"
                        : "Runs 09:00–15:35 IST on trading days while active and stops itself at 15:36 with an end-of-day tick upload."
                )
                .font(.caption)
                .foregroundStyle(Ink.faint)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .task {
            await refreshStates()
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                await refreshStates()
            }
        }
    }

    private func refreshStates() async {
        await alerts.refreshAuthorization()
        bgAvailable = UIApplication.shared.backgroundRefreshStatus == .available
        Paytm.shared.reload()
        tick += 1
    }

    private func handleFix(_ fix: IosSelfCheckItem.Fix) {
        switch fix {
        case .requestNotifications:
            Task { await alerts.requestAuthorization(); tick += 1 }
        case .openSettings:
            if let url = URL(string: UIApplication.openSettingsURLString) {
                openURL(url)
            }
        case .openPaytmLogin:
            openLogin()
        case .startWatching:
            live.start()
        case .openAppSettings:
            openSettings()
        }
    }
}

private struct SetupStepRow: View {
    let number: Int
    let title: String
    let detail: String
    let ok: Bool?
    let warnOnly: Bool
    let actionLabel: String?
    var enabled: Bool = true
    let action: () -> Void

    private var accent: Color {
        switch ok {
        case true: return Ink.go
        case false: return warnOnly ? Ink.warn : Ink.stop
        case nil: return Ink.done
        }
    }

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle().fill(accent.opacity(0.18)).frame(width: 28, height: 28)
                Text(ok == true ? "✓" : "\(number)")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(accent)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.text)
                Text(detail).font(.caption).foregroundStyle(Ink.muted)
            }
            Spacer(minLength: 8)
            if let actionLabel {
                Button(action: action) {
                    Text(actionLabel)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(enabled ? Ink.bg : Ink.faint)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(enabled ? accent : Ink.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .buttonStyle(.plain)
                .disabled(!enabled)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(ok == false ? accent.opacity(0.45) : Ink.line, lineWidth: 1)
        )
    }
}
