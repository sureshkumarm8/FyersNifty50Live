import SwiftUI
import NiftyEngine

/**
 * AGENT — the Mac's v1.2 reports on the phone (port of Android ui/AgentScreen.kt): morning brief, GO
 * explanation, EOD review and weekly health, parsed by the shared AgentReports code. The Android screen
 * also carries the phone's self-check; on the iPhone that lives on the Watch setup screen
 * (`openWatchSetup`, wired by AppShell when that screen exists).
 */
struct AgentView: View {
    let openPaperTwin: () -> Void
    var openWatchSetup: (() -> Void)?
    @ObservedObject private var store = AgentReportStore.shared
    @State private var tick = 0

    var body: some View {
        let _ = tick
        let r = store.reports
        let cdSec = ["brief", "go", "review", "health"].map { store.cooldownRemainingMs($0) }.min().map { $0 / 1000 } ?? 0
        ScrollView {
            VStack(spacing: 14) {
                SelfCheckLink(open: openWatchSetup)
                HStack(spacing: 6) {
                    LabelText("MAC REPORTS")
                    Spacer()
                    if store.loading { ProgressView().controlSize(.small).tint(Ink.done).padding(.trailing, 2) }
                    Chip(text: "Paper twin", selected: false, action: openPaperTwin)
                    Chip(text: cdSec > 0 ? "Wait \(cdSec)s" : "Refresh", selected: cdSec == 0) {
                        if cdSec == 0 { Task { await store.refreshAgentReports() } }
                    }
                }
                if !store.syncConfigured {
                    AgentCard(border: Ink.warn.opacity(0.45)) {
                        Text("Sync is not configured on this phone. Add your OPS key in App settings to receive Mac reports.").font(.footnote).foregroundStyle(Ink.warn)
                    }
                }
                BriefCard(res: r.brief)
                GoExplainCard(res: r.go)
                ReviewCard(res: r.review)
                HealthCard(res: r.health)
            }
            .padding(.horizontal, 16).padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .task { await store.refreshAgentReports() }
        .task {
            // the countdown on the Refresh chip, and a new IST day re-classifying the cached reports
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                tick &+= 1
            }
        }
    }
}

private struct SelfCheckLink: View {
    let open: (() -> Void)?
    var body: some View {
        if let open {
            AgentCard {
                HStack {
                    LabelText("SELF-CHECK")
                    Spacer()
                    Chip(text: "Watch setup", selected: false, action: open)
                }
                Text("Notifications, the live feed, Paytm login and sync are checked on the Watch setup screen.").font(.footnote).foregroundStyle(Ink.muted)
            }
        }
    }
}

private struct AgentCard<Content: View>: View {
    var border: Color = Ink.line
    var bg: Color = Ink.surface
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) { content() }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(bg, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(border, lineWidth: 1))
    }
}

struct ReportBadge: View {
    let text: String
    let color: Color
    var body: some View {
        Text(text).font(.system(size: 10, weight: .bold)).tracking(0.6).foregroundStyle(color)
            .padding(.horizontal, 7).padding(.vertical, 2)
            .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(color.opacity(0.5), lineWidth: 1))
    }
}

private struct ReportHeader: View {
    let title: String
    var worded: String?
    var day: String?
    var at: Int64?
    var body: some View {
        HStack {
            LabelText(title)
            Spacer()
            if worded == "fallback" { ReportBadge(text: "worded by fallback", color: Ink.warn) }
        }
        let parts = [day, at.flatMap { $0 > 0 ? "\(Fmt.clock($0)) IST" : nil }].compactMap { $0 }
        if !parts.isEmpty { Text(parts.joined(separator: " · ")).font(.footnote).foregroundStyle(Ink.faint) }
    }
}

/// "Mac hasn't sent this yet" (+ " (last from DAY)" when the cached report is from another day).
struct MissingText: View {
    let status: ReportStatus
    let day: String?
    var body: some View {
        let extra = status == .otherDay && !(day ?? "").trimmed.isEmpty ? " (last from \(day!))" : ""
        Text("Mac hasn't sent this yet\(extra)").font(.footnote).foregroundStyle(Ink.faint)
    }
}

private struct SmallLabel: View {
    let text: String
    let color: Color
    var body: some View { Text(text).font(.system(size: 10, weight: .bold)).tracking(1.2).foregroundStyle(color).padding(.top, 4) }
}

private struct BriefCard: View {
    let res: ReportResult<BriefReport>
    var body: some View {
        AgentCard {
            let d = res.data
            ReportHeader(title: "MORNING BRIEF", worded: d?.worded, day: d?.day, at: d?.at)
            if res.status != .ok || d == nil {
                MissingText(status: res.status, day: res.day)
            } else if let d {
                ForEach(Array(d.lines.enumerated()), id: \.offset) { _, line in
                    HStack(alignment: .top, spacing: 8) {
                        Text("•").foregroundStyle(Ink.done)
                        Text(line).font(.subheadline).foregroundStyle(Ink.text)
                    }
                }
            }
        }
    }
}

private struct GoExplainCard: View {
    let res: ReportResult<GoReport>
    var body: some View {
        AgentCard(border: res.status == .ok ? Ink.go.opacity(0.45) : Ink.line) {
            let d = res.data
            ReportHeader(title: "GO EXPLANATION", worded: d?.worded, day: d?.day, at: d?.at)
            if res.status != .ok || d == nil {
                MissingText(status: res.status, day: res.day)
            } else if let d {
                Text("\(d.side) · bar \(d.barAt > 0 ? Fmt.clock(d.barAt) : "—")").font(.headline.weight(.bold)).foregroundStyle(Ink.go)
                Text(d.why).font(.subheadline).foregroundStyle(Ink.text)
                if !d.killers.isEmpty {
                    SmallLabel(text: "KILLERS / RISKS", color: Ink.warn)
                    ForEach(d.killers, id: \.self) { Text("• \($0)").font(.footnote).foregroundStyle(Ink.warn) }
                }
            }
        }
    }
}

private struct ReviewCard: View {
    let res: ReportResult<ReviewReport>
    var body: some View {
        AgentCard {
            let d = res.data
            ReportHeader(title: "EOD REVIEW", worded: d?.worded, day: d?.day, at: d?.at)
            if res.status != .ok || d == nil {
                MissingText(status: res.status, day: res.day)
            } else if let d {
                Text(d.text).font(.subheadline).foregroundStyle(Ink.text)
                if !d.rulesKept.isEmpty {
                    SmallLabel(text: "RULES KEPT", color: Ink.go)
                    ForEach(d.rulesKept, id: \.self) { Text("✓ \($0)").font(.footnote).foregroundStyle(Ink.go) }
                }
                if !d.rulesBroken.isEmpty {
                    SmallLabel(text: "RULES BROKEN", color: Ink.stop)
                    ForEach(d.rulesBroken, id: \.self) { Text("✕ \($0)").font(.footnote).foregroundStyle(Ink.stop) }
                }
            }
        }
    }
}

private struct HealthCard: View {
    let res: ReportResult<HealthReport>
    var body: some View {
        let d = res.data
        let alarm = res.status == .ok && d?.driftAlarm == true
        AgentCard(border: alarm ? Ink.stop : Ink.line, bg: alarm ? Ink.stop.opacity(0.08) : Ink.surface) {
            ReportHeader(title: "WEEKLY HEALTH", worded: nil, day: d?.day, at: d?.at)
            if res.status != .ok || d == nil {
                MissingText(status: res.status, day: res.day)
            } else if let d {
                if d.driftAlarm {
                    VStack(alignment: .leading, spacing: 2) {
                        LabelText("DRIFT ALARM", color: Ink.stop)
                        Text(d.driftText.trimmed.isEmpty ? "Recent performance drifted from baseline." : d.driftText).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.stop)
                    }
                    .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Ink.stop.opacity(0.2), in: RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.stop, lineWidth: 1))
                } else if !d.driftText.trimmed.isEmpty {
                    Text(d.driftText).font(.subheadline).foregroundStyle(Ink.text)
                }
                HStack(spacing: 10) {
                    StatPill(label: "REPLAY (\(d.replayDays)d)", value: "\(d.replayWins)/\(d.replayN) · \(signedPts(d.replayPts))", color: Ink.done)
                    StatPill(label: "LAST 10", value: "\(d.driftWins)/\(d.driftN) · \(signedPts(d.driftPts))", color: d.driftAlarm ? Ink.stop : Ink.go)
                }
                if !d.hygiene.isEmpty {
                    SmallLabel(text: "HYGIENE", color: Ink.warn)
                    ForEach(Array(d.hygiene.enumerated()), id: \.offset) { _, h in Text("• \(h.day): \(h.issue)").font(.footnote).foregroundStyle(Ink.warn) }
                }
                if !d.suggestions.isEmpty {
                    SmallLabel(text: "SUGGESTIONS (TEXT ONLY · NEVER AUTO-APPLIED)", color: Ink.muted)
                    ForEach(d.suggestions, id: \.self) { Text("• \($0)").font(.footnote).foregroundStyle(Ink.text.opacity(0.85)) }
                }
            }
        }
    }
}

struct StatPill: View {
    let label: String
    let value: String
    let color: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.system(size: 10, weight: .bold)).tracking(1).foregroundStyle(Ink.muted).lineLimit(1).minimumScaleFactor(0.8)
            Text(value).font(.numbers(14, .bold)).foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.7)
        }
        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

func signedPts(_ v: Double) -> String { "\(v >= 0 ? "+" : "")\(Fmt.num(v)) pts" }
