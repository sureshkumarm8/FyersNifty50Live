import SwiftUI

/// Parsed Mac report envelope from `SyncClient.reportJSON`.
struct MacReport: Equatable, Identifiable {
    let id: String
    let name: String
    let day: String?
    let at: Int64?
    let contentType: String?
    let body: String

    static func parse(json: String?, fallbackName: String) -> MacReport? {
        guard let json, let data = json.data(using: .utf8),
              let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
        let name = (obj["name"] as? String) ?? fallbackName
        let day = obj["day"] as? String
        let at = (obj["at"] as? NSNumber)?.int64Value
        let contentType = obj["contentType"] as? String
        let body = (obj["body"] as? String) ?? ""
        return MacReport(id: name, name: name, day: day, at: at, contentType: contentType, body: body)
    }
}

/// "From the Mac" screen (port of Android `ui/FromTheMacScreen.kt`):
/// Mac & Android presence chips + premarket and eod reports via `SyncClient.reportJSON`.
struct FromTheMacView: View {
    @State private var presence: PresenceSnapshot?
    @State private var premarket: MacReport?
    @State private var eod: MacReport?
    @State private var journal: MacReport?
    @State private var loading = true
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if !SyncClient.shared.configured {
                    Banner(text: "Sync key not set. Add your OPS_PUSH_KEY in App settings to see Mac/Android presence and reports.", color: Ink.warn)
                } else {
                    PresenceBar(presence: presence)

                    if loading {
                        ProgressView().tint(Ink.done)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 32)
                    } else if let error {
                        Banner(text: error, color: Ink.stop)
                    } else {
                        if let premarket {
                            ReportCard(title: "Pre-market", report: premarket)
                        }
                        if let eod {
                            ReportCard(title: "End of Day", report: eod)
                        }
                        if let journal {
                            ReportCard(title: "Journal", report: journal)
                        }
                        if premarket == nil && eod == nil && journal == nil {
                            CardBox {
                                Text("No reports yet. The Mac will share them once available.")
                                    .font(.subheadline)
                                    .foregroundStyle(Ink.muted)
                            }
                        }
                    }

                    Button {
                        Task { await loadAll() }
                    } label: {
                        Label("Refresh", systemImage: "arrow.clockwise")
                            .font(.subheadline.weight(.semibold))
                    }
                    .buttonStyle(.bordered)
                    .tint(Ink.done)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .task { await loadAll() }
        .refreshable { await loadAll() }
    }

    private func loadAll() async {
        guard SyncClient.shared.configured else {
            loading = false
            return
        }
        loading = true
        error = nil
        do {
            async let p = SyncService.shared.fetchPresence()
            async let pre = SyncClient.shared.reportJSON("premarket")
            async let end = SyncClient.shared.reportJSON("eod")
            async let jrn = SyncClient.shared.reportJSON("journal")

            presence = await p
            premarket = MacReport.parse(json: try await pre, fallbackName: "premarket")
            eod = MacReport.parse(json: try await end, fallbackName: "eod")
            journal = MacReport.parse(json: try await jrn, fallbackName: "journal")
        } catch {
            self.error = error.localizedDescription
        }
        loading = false
    }
}

private struct PresenceBar: View {
    let presence: PresenceSnapshot?

    var body: some View {
        HStack(spacing: 10) {
            DevicePresenceChip(label: "Mac", peer: presence?.mac)
            DevicePresenceChip(label: "Android", peer: presence?.phone)
        }
    }
}

private struct DevicePresenceChip: View {
    let label: String
    let peer: PeerPresence?

    var body: some View {
        let (status, color): (String, Color) = {
            guard let peer else { return ("checking…", Ink.faint) }
            if peer.live { return ("live", Ink.go) }
            if let since = peer.offlineSinceIst { return ("since \(since)", Ink.warn) }
            return ("not seen", Ink.muted)
        }()
        HStack(spacing: 8) {
            Circle().fill(color).frame(width: 8, height: 8)
            VStack(alignment: .leading, spacing: 1) {
                Text(label).font(.caption.weight(.bold)).foregroundStyle(Ink.text)
                Text(status).font(.caption2).foregroundStyle(color).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(color.opacity(0.35), lineWidth: 1))
    }
}

private struct ReportCard: View {
    let title: String
    let report: MacReport

    var body: some View {
        CardBox {
            Text(title).font(.headline).foregroundStyle(Ink.text)
            let meta = [report.day, report.at.map { "\(Fmt.clock($0)) IST" }].compactMap { $0 }.joined(separator: " · ")
            if !meta.isEmpty {
                Text(meta).font(.caption).foregroundStyle(Ink.muted)
            }
            if (report.contentType ?? "").contains("markdown") {
                MarkdownLinesView(text: report.body)
            } else {
                Text(report.body)
                    .font(.system(size: 11, design: .monospaced))
                    .foregroundStyle(Ink.muted)
                    .textSelection(.enabled)
            }
        }
    }
}

private struct MarkdownLinesView: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            ForEach(Array(text.components(separatedBy: "\n").enumerated()), id: \.offset) { _, line in
                if line.trimmingCharacters(in: .whitespaces).isEmpty {
                    Spacer().frame(height: 4)
                } else if line.hasPrefix("# ") {
                    Text(String(line.dropFirst(2)))
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(Ink.go)
                        .padding(.top, 4)
                } else if line.hasPrefix("## ") {
                    Text(String(line.dropFirst(3)))
                        .font(.caption.weight(.bold))
                        .foregroundStyle(Ink.done)
                        .padding(.top, 3)
                } else if line.hasPrefix("|") || line.hasPrefix("-") {
                    Text(line)
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(Ink.muted)
                } else {
                    Text(line)
                        .font(.footnote)
                        .foregroundStyle(Ink.text)
                }
            }
        }
    }
}
