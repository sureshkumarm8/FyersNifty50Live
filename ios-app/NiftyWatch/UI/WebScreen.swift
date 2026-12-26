import SwiftUI
import WebKit

/// Where the web screens load from (Android Prefs.webBase). `-webBase <url>` works as a launch argument.
enum WebBase {
    static let defaultBase = "https://fyers-nifty50-live.vercel.app"
    static let key = "webBase"

    static var current: String {
        let s = UserDefaults.standard.string(forKey: key)?.trimmingCharacters(in: .whitespaces) ?? ""
        return s.isEmpty ? defaultBase : s
    }

    static func save(_ base: String) {
        let b = base.trimmingCharacters(in: .whitespaces)
        UserDefaults.standard.set(b.isEmpty ? defaultBase : b, forKey: key)
    }

    /// `<base>/?embed=1&view=<view>` (Android: Uri.buildUpon().appendQueryParameter(...)).
    static func url(base: String, view: String) -> URL? {
        guard var c = URLComponents(string: WebHost.trimSlash(base)), c.scheme != nil, c.host != nil else { return nil }
        if c.path.isEmpty { c.path = "/" }
        c.queryItems = (c.queryItems ?? []) + [URLQueryItem(name: "embed", value: "1"), URLQueryItem(name: "view", value: view)]
        return c.url
    }
}

/**
 * One WKWebView for every web screen, kept alive for the whole app session so the web app's login
 * (localStorage), live data and scroll state survive menu switches (port of Android WebHost). Switching
 * screens calls window.__nifty50SetView(view) (no reload); the first load (or a different base URL)
 * loads <base>/?embed=1&view=<view>.
 */
@MainActor
final class WebHost: NSObject, ObservableObject, WKNavigationDelegate {
    static let shared = WebHost()

    @Published private(set) var progress: Double = 0
    @Published private(set) var error: String?

    let view: WKWebView
    private var loadedBase: String?
    private var lastView = "summary"
    private var pageReady = false
    private var progressObs: NSKeyValueObservation?
    private let refresh = UIRefreshControl()

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.applicationNameForUserAgent = "Nifty50Watch/1"
        config.allowsInlineMediaPlayback = true
        view = WKWebView(frame: .zero, configuration: config)
        super.init()
        let bg = UIColor(red: 0x02 / 255, green: 0x06 / 255, blue: 0x17 / 255, alpha: 1)
        view.isOpaque = false
        view.backgroundColor = bg
        view.scrollView.backgroundColor = bg
        view.navigationDelegate = self
        view.allowsBackForwardNavigationGestures = false
        refresh.tintColor = .lightGray
        refresh.addTarget(self, action: #selector(pulled), for: .valueChanged)
        view.scrollView.refreshControl = refresh
        progressObs = view.observe(\.estimatedProgress, options: [.new]) { [weak self] wv, _ in
            let p = wv.estimatedProgress
            Task { @MainActor in self?.progress = p }
        }
    }

    func show(base: String, webView: String) {
        let b = Self.trimSlash(base)
        if loadedBase == b && pageReady && error == nil {
            view.evaluateJavaScript("(window.__nifty50SetView ? window.__nifty50SetView('\(webView)') : false)") { [weak self] r, _ in
                Task { @MainActor in if (r as? Bool) != true && (r as? NSNumber)?.boolValue != true { self?.load(b, webView) } }
            }
        } else {
            load(b, webView)
        }
    }

    private func load(_ base: String, _ webView: String) {
        loadedBase = base
        lastView = webView
        error = nil
        guard let url = WebBase.url(base: base, view: webView) else {
            error = "Not a web address: \(base)"
            return
        }
        view.load(URLRequest(url: url))
    }

    func reload() {
        error = nil
        // a first load that failed has no page to reload: load it again
        if view.url == nil, let b = loadedBase { load(b, lastView) } else { view.reload() }
    }

    @objc private func pulled() { reload() }

    nonisolated static func trimSlash(_ s: String) -> String {
        var b = s
        while b.hasSuffix("/") { b.removeLast() }
        return b
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        pageReady = false; self.error = nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true; refresh.endRefreshing()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let host = ((error as NSError).userInfo[NSURLErrorFailingURLErrorKey] as? URL)?.host ?? webView.url?.host ?? ""
        fail(error, host: host)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        let host = webView.url?.host ?? ""
        fail(error, host: host)
    }

    private func fail(_ err: Error, host: String) {
        refresh.endRefreshing()
        let ns = err as NSError
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return }
        error = "\(ns.localizedDescription)\(host.isEmpty ? "" : " (\(host))")"
    }
}

private struct WebViewHost: UIViewRepresentable {
    let host: WebHost
    func makeUIView(context: Context) -> UIView {
        let box = UIView()
        box.backgroundColor = .clear
        attach(to: box)
        return box
    }
    func updateUIView(_ box: UIView, context: Context) {
        if host.view.superview !== box { attach(to: box) }
    }
    private func attach(to box: UIView) {
        host.view.removeFromSuperview()
        host.view.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(host.view)
        NSLayoutConstraint.activate([
            host.view.leadingAnchor.constraint(equalTo: box.leadingAnchor),
            host.view.trailingAnchor.constraint(equalTo: box.trailingAnchor),
            host.view.topAnchor.constraint(equalTo: box.topAnchor),
            host.view.bottomAnchor.constraint(equalTo: box.bottomAnchor),
        ])
    }
}

/// A web screen (port of Android WebScreen): the shared web view, a thin progress bar, and a full-screen
/// error with "Try again". Pull down to reload. "Mac" screens say they need the Mac's local server.
struct WebScreen: View {
    let dest: Dest
    @ObservedObject private var host = WebHost.shared
    @AppStorage(WebBase.key) private var storedBase = WebBase.defaultBase
    @State private var addressOpen = false

    private var base: String { WebBase.current }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                if dest.needsMac {
                    Text("Mac").font(.system(size: 9, weight: .bold)).tracking(0.5).foregroundStyle(Ink.muted)
                        .padding(.horizontal, 5).padding(.vertical, 1)
                        .overlay(RoundedRectangle(cornerRadius: 6).stroke(Ink.line, lineWidth: 1))
                    Text("Uses the Mac's local server; limited from the phone.").font(.caption).foregroundStyle(Ink.faint).lineLimit(1).minimumScaleFactor(0.8)
                } else {
                    Text(URL(string: base)?.host ?? base).font(.caption).foregroundStyle(Ink.faint).lineLimit(1)
                }
                Spacer(minLength: 4)
                Button { addressOpen = true } label: {
                    Label("Address", systemImage: "link").font(.caption.weight(.semibold)).foregroundStyle(Ink.done)
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 6)
            ZStack(alignment: .top) {
                Color(red: 0x02 / 255, green: 0x06 / 255, blue: 0x17 / 255)
                WebViewHost(host: host)
                if host.progress > 0 && host.progress < 1 {
                    ProgressView(value: host.progress).progressViewStyle(.linear).tint(Ink.done).frame(height: 2)
                }
                if let msg = host.error {
                    VStack(spacing: 0) {
                        Text("Can't open \(dest.label)").font(.title2.weight(.black)).foregroundStyle(Ink.text).multilineTextAlignment(.center)
                        Text(msg).font(.subheadline).foregroundStyle(Ink.muted).multilineTextAlignment(.center).padding(.top, 8).padding(.bottom, 20)
                        Button { host.reload() } label: {
                            Text("Try again").font(.body.weight(.semibold)).foregroundStyle(Ink.bg)
                                .padding(.horizontal, 20).padding(.vertical, 10)
                                .background(Ink.done, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }.buttonStyle(.plain)
                    }
                    .padding(32)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Ink.bg)
                }
            }
        }
        .task(id: "\(dest.rawValue)|\(storedBase)") { host.show(base: base, webView: dest.webView ?? "summary") }
        .sheet(isPresented: $addressOpen) { WebAddressSheet().presentationDetents([.medium]) }
    }
}

/// "Web app address" (Android SettingsScreen card), here as a sheet on the web screens.
private struct WebAddressSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var base = WebBase.current

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Web app address").font(.headline).foregroundStyle(Ink.text)
            Text("Where the web screens load from. Default: the Vercel app. The Mac's dev server on your Wi-Fi (e.g. http://192.168.1.20:5173, or http://localhost:5173 in the Simulator) makes the \"Mac\" screens work.")
                .font(.footnote).foregroundStyle(Ink.muted)
            TextField("https://…", text: $base)
                .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                .font(.subheadline).foregroundStyle(Ink.text)
                .padding(12)
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Ink.line, lineWidth: 1))
            HStack(spacing: 8) {
                Chip(text: "Save", selected: true) { WebBase.save(base); dismiss() }
                Chip(text: "Vercel", selected: false) { base = WebBase.defaultBase; WebBase.save(base); dismiss() }
                Chip(text: "This Mac (Simulator)", selected: false) { base = "http://localhost:5173"; WebBase.save(base); dismiss() }
            }
            Spacer()
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface.ignoresSafeArea())
    }
}
