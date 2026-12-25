import SwiftUI
import WebKit

/// PAYTM LOGIN inside the app (port of Android `LoginScreen` in `ReadyScreen.kt`).
/// The user types their OTP and passcode on Paytm's own page. Only the read-only access token
/// is saved (Keychain, with expiry). Never logs tokens or page contents.
struct PaytmLoginView: View {
    @ObservedObject private var prefs = Preferences.shared
    let onDone: () -> Void

    @State private var statusText = "Opening Paytm…"
    @State private var isError = false
    @State private var loginURL: URL?
    @State private var sessionId = ""
    @State private var finished = false
    @State private var pastedURL = ""
    @State private var loggedInToday = Paytm.shared.loggedInToday()

    var body: some View {
        VStack(spacing: 8) {
            if loggedInToday, let s = Paytm.shared.session, loginURL == nil {
                CardBox {
                    LabelText("PAYTM SESSION", color: Ink.go)
                    Text("Logged in today at \(Fmt.clock(s.savedAt)) IST")
                        .font(.headline)
                        .foregroundStyle(Ink.text)
                    if let exp = s.expiresAt {
                        Text("Read-only token in Keychain · expires \(Fmt.dayLabel(exp)) \(Fmt.clock(exp)) IST")
                            .font(.caption)
                            .foregroundStyle(Ink.muted)
                    }
                    HStack(spacing: 10) {
                        Button("Log in again") { Task { await startLogin() } }
                            .buttonStyle(.borderedProminent)
                            .tint(Ink.done)
                        Button("Log out", role: .destructive) {
                            Paytm.shared.logout()
                            loggedInToday = false
                            Task { await startLogin() }
                        }
                        .buttonStyle(.bordered)
                    }
                }
                .padding(.horizontal, 16)
                Spacer()
            } else {
                Text(statusText)
                    .font(.caption)
                    .foregroundStyle(isError ? Ink.stop : Ink.muted)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 16)

                if let url = loginURL {
                    HStack(spacing: 8) {
                        TextField("…or paste final redirect URL with requestToken=", text: $pastedURL)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .font(.footnote)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 8)
                            .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .foregroundStyle(Ink.text)
                        Button("Use") {
                            if !handleRedirect(pastedURL.trimmingCharacters(in: .whitespacesAndNewlines)) {
                                isError = true
                                statusText = "That address has no requestToken= from the final step. Complete the passcode step first."
                            }
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(Ink.bg)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 9)
                        .background(Ink.done, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                    .padding(.horizontal, 16)

                    PaytmWebView(url: url) { navURL in
                        handleRedirect(navURL)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color.white)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .padding(.horizontal, 8)
                    .padding(.bottom, 8)
                } else if isError {
                    Button("Try again") { Task { await startLogin() } }
                        .buttonStyle(.borderedProminent)
                        .tint(Ink.done)
                        .padding(.top, 12)
                    Spacer()
                } else {
                    ProgressView().tint(Ink.done).padding(.top, 32)
                    Spacer()
                }
            }
        }
        .task {
            loggedInToday = Paytm.shared.loggedInToday()
            if !loggedInToday {
                await startLogin()
            }
        }
    }

    private func startLogin() async {
        isError = false
        finished = false
        loginURL = nil
        let base = prefs.normalizedWebBase
        let viaMac = base.contains("localhost") || base.contains("127.0.0.1")
        statusText = "Requesting Paytm login URL…"
        do {
            let (sid, url) = try await Paytm.shared.initLogin(webBase: base)
            sessionId = sid
            loginURL = url
            statusText = "Type your OTP & passcode on Paytm's page · exchange via \(viaMac ? "the Mac" : "Vercel")"
        } catch {
            isError = true
            statusText = "Could not start the login: \(error.localizedDescription)"
        }
    }

    @discardableResult
    private func handleRedirect(_ urlString: String) -> Bool {
        guard let requestToken = Paytm.extractRequestToken(from: urlString) else {
            return false
        }
        if finished { return true }
        finished = true
        isError = false
        statusText = "Signing in…"
        let base = prefs.normalizedWebBase
        let sid = sessionId
        Task {
            do {
                try await Paytm.shared.completeLogin(webBase: base, sessionId: sid, requestToken: requestToken)
                loggedInToday = true
                statusText = "Logged in · read-only token saved in Keychain"
                try? await Task.sleep(nanoseconds: 400_000_000)
                onDone()
            } catch {
                isError = true
                finished = false
                statusText = "Login failed: \(error.localizedDescription)"
            }
        }
        return true
    }
}

private struct PaytmWebView: UIViewRepresentable {
    let url: URL
    let onRedirect: (String) -> Bool

    func makeCoordinator() -> Coordinator { Coordinator(onRedirect: onRedirect) }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.defaultWebpagePreferences.allowsContentJavaScript = true
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.customUserAgent = Paytm.desktopUserAgent
        wv.navigationDelegate = context.coordinator
        wv.backgroundColor = .white
        wv.scrollView.backgroundColor = .white
        wv.load(URLRequest(url: url))
        return wv
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        context.coordinator.onRedirect = onRedirect
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        var onRedirect: (String) -> Bool

        init(onRedirect: @escaping (String) -> Bool) {
            self.onRedirect = onRedirect
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            if let str = navigationAction.request.url?.absoluteString, onRedirect(str) {
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            if let str = webView.url?.absoluteString, onRedirect(str) {
                webView.stopLoading()
            }
        }
    }
}
