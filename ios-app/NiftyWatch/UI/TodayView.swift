import SwiftUI
import NiftyEngine

/// Today's setup timeline, stages, summary and alerts (port of Android `ui/TodayScreen.kt`).
struct TodayView: View {
    @EnvironmentObject var model: WatchModel

    var body: some View {
        let ui = model.ui
        let goT = ui.firstGo?.barAt
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                SummaryCard(ui: ui)

                HStack(alignment: .firstTextBaseline) {
                    LabelText("SETUP TIMELINE")
                    Spacer()
                    Text("LONG \(stageLabel(ui.longStage)) · SHORT \(stageLabel(ui.shortStage))")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(Ink.faint)
                }
                .padding(.top, 6)

                if ui.events.isEmpty {
                    Text("No setups yet.")
                        .font(.subheadline)
                        .foregroundStyle(Ink.faint)
                        .padding(.vertical, 6)
                } else {
                    ForEach(Array(ui.events.enumerated()), id: \.offset) { _, e in
                        let isGo = e.stage == .confirmed && e.t == goT
                        EventRow(event: e, isGo: isGo, goAlreadySet: goT != nil)
                    }
                }

                if !ui.alerts.isEmpty {
                    LabelText("ALERTS").padding(.top, 6)
                    ForEach(Array(ui.alerts.enumerated()), id: \.offset) { _, a in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(Fmt.clock(a.at)) · \(a.title)")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(a.urgent ? Ink.warn : Ink.text)
                            Text(a.body)
                                .font(.caption)
                                .foregroundStyle(Ink.faint)
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Ink.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
    }
}

private func stageLabel(_ s: Stage) -> String {
    s.name.replacingOccurrences(of: "_", with: " ")
}

private func stageColor(_ s: Stage) -> Color {
    switch s {
    case .confirmed: return Ink.go
    case .failed: return Ink.stop
    case .turning: return Ink.warn
    case .stalling: return Ink.done
    case .atWall: return Ink.muted
    default: return Ink.faint
    }
}

private struct SummaryCard: View {
    let ui: WatchUi
    var body: some View {
        CardBox {
            LabelText("TODAY'S GO")
            if let g = ui.firstGo {
                Text("\(g.side.name) off \(Fmt.inr(g.wall)) at \(Fmt.clock(g.confirmedAt))")
                    .font(.title3.weight(.bold))
                    .foregroundStyle(Ink.text)
                Text("entry \(Fmt.inr(g.entry)) · stop \(Fmt.inr(g.stop)) · target \(Fmt.inr(g.target)) · act until \(Fmt.clock(g.validUntil, seconds: true))")
                    .font(.numbers(13))
                    .foregroundStyle(Ink.muted)
                let (txt, col) = shadowSummary(ui.shadow)
                Text("\(txt) (for the record)")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(col)
            } else {
                Text("None yet").font(.title3.weight(.bold)).foregroundStyle(Ink.text)
                Text("Only the first confirmation that passes the day rule counts. One trade a day.")
                    .font(.caption)
                    .foregroundStyle(Ink.faint)
            }
            Text("Floor \(ui.walls?.floor.value.map { Fmt.inr($0) } ?? "—") · Ceiling \(ui.walls?.ceiling.value.map { Fmt.inr($0) } ?? "—")")
                .font(.caption)
                .foregroundStyle(Ink.faint)
                .padding(.top, 2)
        }
    }

    private func shadowSummary(_ s: Shadow?) -> (String, Color) {
        guard let res = s?.result else { return ("System trade: open", Ink.muted) }
        let pts = s?.points.value ?? 0
        switch res {
        case .target: return ("System trade: TARGET +\(Fmt.num(pts)) pts", Ink.go)
        case .stop: return ("System trade: STOP \(Fmt.num(pts)) pts", Ink.stop)
        case .time: return ("System trade: time exit \(Fmt.num(pts)) pts", Ink.done)
        default: return ("System trade: open", Ink.muted)
        }
    }
}

private struct EventRow: View {
    let event: SetupEvent
    let isGo: Bool
    let goAlreadySet: Bool

    var body: some View {
        let col = stageColor(event.stage)
        HStack(alignment: .center, spacing: 10) {
            Text(Fmt.clock(event.t))
                .font(.numbers(13))
                .foregroundStyle(Ink.muted)
                .frame(width: 44, alignment: .leading)
            Circle().fill(col).frame(width: 10, height: 10)
            VStack(alignment: .leading, spacing: 2) {
                let sideTxt = event.side.isLong ? "LONG off floor" : "SHORT off ceiling"
                Text("\(sideTxt) \(Fmt.inr(event.wall)) · \(stageLabel(event.stage))\(isGo ? " · TODAY'S GO" : "")")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Ink.text)
                Text(event.note)
                    .font(.caption)
                    .foregroundStyle(Ink.faint)
                if let p = event.plan {
                    let suffix = (!isGo && goAlreadySet) ? " · not counted" : ""
                    Text("entry \(Fmt.inr(p.entry)) · stop \(Fmt.inr(p.stop)) · target \(Fmt.inr(p.target))\(suffix)")
                        .font(.numbers(12))
                        .foregroundStyle(col)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(isGo ? Ink.go.opacity(0.14) : Ink.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .stroke(isGo ? Ink.go.opacity(0.6) : Ink.line, lineWidth: 1)
        )
    }
}
