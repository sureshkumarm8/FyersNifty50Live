import SwiftUI
import NiftyEngine

/**
 * PAPER TWIN — the system's first GO traded on paper vs what you did, today and over the latest 10 sessions
 * (port of Android ui/PaperTwinScreen.kt). Phone sessions (PaperTwinStore, live days only) merged with the
 * Mac's `paper` report, Mac winning per day, by the shared PaperTwin code.
 */
struct PaperTwinView: View {
    @EnvironmentObject private var model: WatchModel
    @ObservedObject private var store = AgentReportStore.shared
    @ObservedObject private var recorder = PaperTwinRecorder.shared
    @State private var localTick = 0
    @State private var local: [PaperSession] = []
    @State private var tick = 0

    var body: some View {
        let _ = tick
        let mac = store.reports.paper.data?.sessions ?? []
        let merged = PaperTwin.shared.mergeSessions(local: local, mac: mac)
        let board = PaperTwin.shared.computeScoreboard(mergedNewestFirst: merged, limit: 10)
        let todayDay = Fmt.date(Clock.nowMs())
        let todaySession = merged.first { $0.day == todayDay }
        let cdSec = store.cooldownRemainingMs("paper") / 1000

        ScrollView {
            VStack(spacing: 14) {
                if model.ui.isReplay {
                    Banner(text: "Replay is practice — replayed days are never saved to Paper twin.", color: Ink.done)
                }
                HStack(spacing: 6) {
                    LabelText("PAPER TWIN · SYSTEM VS YOU")
                    Spacer()
                    if store.loading { ProgressView().controlSize(.small).tint(Ink.done).padding(.trailing, 2) }
                    Chip(text: cdSec > 0 ? "Wait \(cdSec)s" : "Refresh", selected: cdSec == 0) {
                        if cdSec == 0 {
                            localTick += 1
                            Task { await store.refreshPaperReport() }
                        }
                    }
                }
                PaperCard(border: Ink.done.opacity(0.5)) {
                    LabelText("TODAY · \(todayDay)")
                    if let s = todaySession {
                        TodaySessionContent(s: s)
                    } else {
                        Text("No paper twin record for today yet.").font(.subheadline).foregroundStyle(Ink.faint)
                        Text("Saved automatically when today's shadow closes, when you enter/skip a GO, or at 15:30 IST.").font(.footnote).foregroundStyle(Ink.faint)
                    }
                }
                PaperCard {
                    LabelText("10-SESSION SCOREBOARD")
                    if board.sessionsCount == 0 {
                        Text("No sessions recorded yet.").font(.footnote).foregroundStyle(Ink.faint)
                    } else {
                        HStack(spacing: 10) {
                            Metric(label: "SYSTEM PTS", value: "\(board.systemPts >= 0 ? "+" : "")\(Fmt.num(board.systemPts))", color: board.systemPts >= 0 ? Ink.go : Ink.stop)
                            Metric(label: "WINS", value: "\(board.wins)/\(board.closedCount)\(board.winRatePct.value.map { " (\(Fmt.num($0))%)" } ?? "")", color: Ink.done)
                        }
                        HStack(spacing: 10) {
                            Metric(label: "YOUR CHOICES", value: "\(board.enteredCount) in · \(board.skippedCount) skip · \(board.noneCount) none", color: Ink.text)
                            Metric(label: "HESITATION", value: "\(Fmt.num(board.hesitationCostPts)) pts", color: board.hesitationCostPts > 0 ? Ink.warn : Ink.go)
                        }
                        Text("Across the latest \(board.sessionsCount) session(s) (\(board.goCount) with a GO). Mac rows override phone rows for the same day.")
                            .font(.footnote).foregroundStyle(Ink.faint)
                    }
                }
                if !merged.isEmpty {
                    LabelText("HISTORY (\(merged.count))").frame(maxWidth: .infinity, alignment: .leading)
                    ForEach(merged, id: \.day) { s in
                        PaperCard {
                            HStack {
                                Text(s.day).font(.numbers(14, .bold)).foregroundStyle(Ink.text)
                                Spacer()
                                Text(s.source.uppercased()).font(.system(size: 9, weight: .bold)).tracking(1)
                                    .foregroundStyle(s.source == "mac" ? Ink.done : Ink.muted)
                                    .padding(.horizontal, 6).padding(.vertical, 2)
                                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(Ink.line, lineWidth: 1))
                            }
                            Text(PaperTwin.shared.summaryLine(s: s)).font(.footnote).foregroundStyle(lineColor(s, neutral: Ink.muted))
                        }
                    }
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .task { await store.refreshPaperReport() }
        .task(id: "\(localTick)|\(recorder.savedCount)|\(model.ui.isReplay)") { local = await Task.detached { PaperTwinStore.shared.loadAll() }.value }
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                tick &+= 1
            }
        }
    }
}

private func lineColor(_ s: PaperSession, neutral: Color) -> Color {
    let pts = s.pts.value ?? 0
    if s.you == .skipped && pts > 0 { return Ink.warn }
    if pts > 0 { return Ink.go }
    if pts < 0 { return Ink.stop }
    return neutral
}

private struct TodaySessionContent: View {
    let s: PaperSession
    var body: some View {
        Text(PaperTwin.shared.summaryLine(s: s)).font(.headline.weight(.bold)).foregroundStyle(lineColor(s, neutral: Ink.text))
        if let g = s.go {
            Text("\(g.side.name) \(Fmt.clock(g.barAt)) · entry \(Fmt.inr(g.entry)) · stop \(Fmt.inr(g.stop)) · target \(Fmt.inr(g.target)) · result \(s.result?.name ?? "OPEN")")
                .font(.numbers(12, .regular)).foregroundStyle(Ink.muted)
        }
        if let cost = PaperTwin.shared.hesitationCost(s: s).value, cost > 0 {
            Text("Cost of hesitation: \(Fmt.num(cost)) pts").font(.footnote).foregroundStyle(Ink.warn)
        }
    }
}

private struct Metric: View {
    let label: String
    let value: String
    let color: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.system(size: 10, weight: .bold)).tracking(1).foregroundStyle(Ink.muted)
            Text(value).font(.numbers(15, .bold)).foregroundStyle(color).lineLimit(2).minimumScaleFactor(0.7)
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

private struct PaperCard<Content: View>: View {
    var border: Color = Ink.line
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) { content() }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(border, lineWidth: 1))
    }
}
