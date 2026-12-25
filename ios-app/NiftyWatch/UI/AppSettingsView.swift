import SwiftUI
import UIKit

/// App settings screen (port of Android `SettingsScreen` in `AppShell.kt`):
/// Sync key with Verify & Clear, Paytm login/logout + token status, notification settings,
/// Desk mode, auto-start toggle, and web app address.
struct AppSettingsView: View {
    @ObservedObject private var prefs = Preferences.shared
    @ObservedObject private var alerts = AlertRouter.shared
    @ObservedObject private var live = LiveWatch.shared
    @Environment(\.openURL) private var openURL

    let openLogin: () -> Void

    @State private var opsKeyInput = ""
    @State private var showKey = false
    @State private var keySaved = SyncClient.shared.configured
    @State private var verifying = false
    @State private var verifyResult: (ok: Bool, message: String)?
    @State private var paytmLoggedIn = Paytm.shared.loggedInToday()
    @State private var webBaseInput = Preferences.shared.webBase

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                // 1. Sync key
                CardBox {
                    Text("Sync with the Mac").font(.headline).foregroundStyle(Ink.text)
                    Text("Share today's GO, logged trades, skips, presence and reports. Use the same OPS_PUSH_KEY as the Mac (.env.local) and Vercel.")
                        .font(.caption).foregroundStyle(Ink.muted)
                    Text(keySaved ? "Key saved in Keychain ✓ (paste a new one to replace)" : "No key saved yet")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(keySaved ? Ink.go : Ink.warn)

                    HStack(spacing: 8) {
                        Group {
                            if showKey {
                                TextField(keySaved ? "New OPS key (optional)" : "Paste OPS key", text: $opsKeyInput)
                            } else {
                                SecureField(keySaved ? "New OPS key (optional)" : "Paste OPS key", text: $opsKeyInput)
                            }
                        }
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .font(.footnote)
                        .foregroundStyle(Ink.text)
                        Button { showKey.toggle() } label: {
                            Image(systemName: showKey ? "eye.slash" : "eye").foregroundStyle(Ink.muted)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(10)
                    .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    HStack(spacing: 8) {
                        Chip(text: verifying ? "Checking…" : "Save & Verify", selected: true) {
                            saveAndVerify()
                        }
                        if keySaved {
                            Chip(text: "Verify", selected: false) {
                                if !verifying { runVerify() }
                            }
                            Chip(text: "Clear", selected: false) {
                                SyncClient.shared.clearKey()
                                keySaved = false
                                opsKeyInput = ""
                                verifyResult = nil
                            }
                        }
                    }

                    if let res = verifyResult {
                        Banner(text: res.message, color: res.ok ? Ink.go : Ink.warn)
                    } else if let err = SyncService.shared.lastError {
                        Text("⚠ \(err)").font(.caption).foregroundStyle(Ink.stop)
                    }

                    let lastSync = SyncService.shared.lastSyncAtMs
                    if lastSync > 0 {
                        let ageSec = max(0, (Clock.nowMs() - lastSync) / 1000)
                        let ageStr = ageSec < 60 ? "\(ageSec)s" : (ageSec < 3600 ? "\(ageSec / 60)m" : "\(ageSec / 3600)h")
                        Text("Last sync: \(ageStr) ago · device: \(SyncClient.device)")
                            .font(.caption2).foregroundStyle(Ink.faint)
                    }
                }

                // 2. Paytm login / logout + token status
                CardBox {
                    Text("Paytm Money (read-only)").font(.headline).foregroundStyle(Ink.text)
                    if paytmLoggedIn, let s = Paytm.shared.session {
                        Text("Logged in today at \(Fmt.clock(s.savedAt)) IST")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Ink.go)
                        if let exp = s.expiresAt {
                            Text("Token stored in Keychain · expires \(Fmt.dayLabel(exp)) \(Fmt.clock(exp)) IST")
                                .font(.caption).foregroundStyle(Ink.muted)
                        }
                    } else if Paytm.shared.expired {
                        Text("Token expired — log in again").font(.subheadline.weight(.semibold)).foregroundStyle(Ink.warn)
                    } else {
                        Text("Not logged in for today").font(.subheadline).foregroundStyle(Ink.muted)
                    }
                    HStack(spacing: 8) {
                        Chip(text: paytmLoggedIn ? "Log in again" : "Paytm login", selected: true) { openLogin() }
                        if Paytm.shared.session != nil {
                            Chip(text: "Log out", selected: false) {
                                Paytm.shared.logout()
                                paytmLoggedIn = false
                            }
                        }
                    }
                }

                // 3. Notification settings
                CardBox {
                    Text("Notifications").font(.headline).foregroundStyle(Ink.text)
                    Text(alerts.notificationsAllowed
                         ? (alerts.timeSensitiveAllowed ? "Allowed · Time-sensitive ON" : "Allowed · Time-sensitive OFF")
                         : "Not allowed")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(alerts.notificationsAllowed ? (alerts.timeSensitiveAllowed ? Ink.go : Ink.warn) : Ink.stop)
                    Text("GO alerts use Time Sensitive interruption level when enabled so they break through Focus modes.")
                        .font(.caption).foregroundStyle(Ink.muted)
                    HStack(spacing: 8) {
                        if !alerts.notificationsAllowed && alerts.authorizationStatus == .notDetermined {
                            Chip(text: "Allow notifications", selected: true) {
                                Task { _ = await alerts.requestAuthorization() }
                            }
                        }
                        Chip(text: "Open iOS Settings", selected: false) {
                            if let url = URL(string: UIApplication.openSettingsURLString) {
                                openURL(url)
                            }
                        }
                    }
                }

                // 4. Watching behaviour
                CardBox {
                    Toggle(isOn: $prefs.deskMode) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Desk mode").font(.headline).foregroundStyle(Ink.text)
                            Text("Keep the screen awake while live watching.").font(.caption).foregroundStyle(Ink.muted)
                        }
                    }
                    .tint(Ink.go)
                    .onChange(of: prefs.deskMode) { _, _ in live.applyDeskMode() }

                    Divider().overlay(Ink.line)

                    Toggle(isOn: $prefs.autoStart) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Auto-start watching").font(.headline).foregroundStyle(Ink.text)
                            Text("Start automatically when active on trading days 09:00–15:35 IST with a valid token.").font(.caption).foregroundStyle(Ink.muted)
                        }
                    }
                    .tint(Ink.go)
                }

                // 5. Web app address
                CardBox {
                    Text("Web app address").font(.headline).foregroundStyle(Ink.text)
                    Text("Used for Paytm login token exchange and web screens. Default: Vercel.")
                        .font(.caption).foregroundStyle(Ink.muted)
                    TextField(Preferences.defaultWebBase, text: $webBaseInput)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                        .font(.footnote)
                        .foregroundStyle(Ink.text)
                        .padding(10)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    HStack(spacing: 8) {
                        Chip(text: "Save", selected: true) {
                            let clean = webBaseInput.trimmingCharacters(in: .whitespacesAndNewlines)
                            prefs.webBase = clean.isEmpty ? Preferences.defaultWebBase : clean
                            webBaseInput = prefs.webBase
                        }
                        Chip(text: "Vercel", selected: false) {
                            prefs.webBase = Preferences.defaultWebBase
                            webBaseInput = Preferences.defaultWebBase
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .onAppear {
            keySaved = SyncClient.shared.configured
            Paytm.shared.reload()
            paytmLoggedIn = Paytm.shared.loggedInToday()
            webBaseInput = prefs.webBase
            Task { await alerts.refreshAuthorization() }
        }
    }

    private func saveAndVerify() {
        let trimmed = opsKeyInput.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !verifying else { return }
        if trimmed.isEmpty && keySaved {
            runVerify()
            return
        }
        if trimmed.isEmpty {
            verifyResult = (false, "Paste the key first.")
            return
        }
        if trimmed.contains("•") || trimmed.rangeOfCharacter(from: .whitespacesAndNewlines) != nil {
            verifyResult = (false, "That is not a valid key (contains dots or spaces). Paste only the key.")
            return
        }
        if SyncClient.shared.setKey(trimmed) {
            keySaved = true
            opsKeyInput = ""
            runVerify()
        } else {
            verifyResult = (false, "Could not save key to Keychain.")
        }
    }

    private func runVerify() {
        verifying = true
        Task {
            let res = await SyncService.shared.verify()
            verifyResult = res
            verifying = false
        }
    }
}
