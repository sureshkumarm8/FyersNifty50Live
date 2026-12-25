import SwiftUI
import WebKit

/// Web screens container — 8 embedded WKWebView screens with URLs from Android.
struct WebContainerView: View {
    @EnvironmentObject var model: WatchModel
    let dest: Dest

    var body: some View {
        let (title, url) = webScreenInfo(dest)
        VStack(spacing: 0) {
            Text(title)
                .font(.title3.weight(.semibold))
                .foregroundStyle(Ink.text)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16).padding(.vertical, 10)
            WebViewContainer(url: url)
        }
        .background(Ink.bg)
    }

    private func webScreenInfo(_ dest: Dest) -> (String, URL) {
        let baseURL = "https://fyers-nifty50-live.vercel.app"
        let device = "iphone"

        let (path, title) = {
            switch dest {
            case .cockpit: return ("/web/cockpit", "Cockpit")
            case .stocks: return ("/web/stocks", "Stocks")
            case .options: return ("/web/options", "Options")
            case .history: return ("/web/history", "History")
            case .preMarket: return ("/web/pre-market", "Pre-market")
            case .aiLab: return ("/web/ai-lab", "AI Lab")
            case .vision: return ("/web/vision", "Vision")
            case .paper: return ("/web/paper", "Paper")
            case .webManual: return ("/web/manual", "Manual")
            case .autoTrade: return ("/web/auto-trade", "AutoTrade")
            case .nifty50Ops: return ("/web/nifty50-ops", "Nifty50Ops")
            case .webSettings: return ("/web/settings", "Settings")
            default: return ("/", "Web")
            }
        }()

        let fullURL = URL(string: "\(baseURL)\(path)?device=\(device)")!
        return (title, fullURL)
    }
}

private struct WebViewContainer: View {
    let url: URL
    @State private var isLoading = true
    @State private var loadError: String?

    var body: some View {
        ZStack {
            if let error = loadError {
                VStack(spacing: 12) {
                    Image(systemName: "wifi.slash")
                        .font(.title)
                        .foregroundStyle(Ink.muted)
                    Text("Failed to load")
                        .font(.headline)
                        .foregroundStyle(Ink.text)
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(Ink.faint)
                        .lineLimit(2)
                    Button("Try again") {
                        loadError = nil
                        isLoading = true
                    }
                    .buttonStyle(.bordered)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Ink.bg)
            } else {
                WebView(url: url, isLoading: $isLoading, error: $loadError)
                    .background(Ink.bg)
                if isLoading {
                    ProgressView()
                        .foregroundStyle(Ink.done)
                }
            }
        }
    }
}

/// SwiftUI wrapper for WKWebView.
private struct WebView: UIViewRepresentable {
    let url: URL
    @Binding var isLoading: Bool
    @Binding var error: String?

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        let wv = WKWebView(frame: .zero, configuration: config)
        wv.navigationDelegate = context.coordinator
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.backgroundColor = .clear

        // Set dark user interface style
        if #available(iOS 13.0, *) {
            wv.overrideUserInterfaceStyle = .dark
        }

        return wv
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        let request = URLRequest(url: url, cachePolicy: .returnCacheDataElseLoad, timeoutInterval: 15)
        uiView.load(request)
    }

    func makeCoordinator() -> Coordinator {
        Coordinator(isLoading: $isLoading, error: $error)
    }

    class Coordinator: NSObject, WKNavigationDelegate {
        @Binding var isLoading: Bool
        @Binding var error: String?

        init(isLoading: Binding<Bool>, error: Binding<String?>) {
            self._isLoading = isLoading
            self._error = error
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            isLoading = true
            error = nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            isLoading = false
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            isLoading = false
            self.error = error.localizedDescription
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            isLoading = false
            self.error = error.localizedDescription
        }
    }
}
