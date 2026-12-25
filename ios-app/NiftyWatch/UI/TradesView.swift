import SwiftUI
import NiftyEngine

/// TRADES — every trade from Entered to exit, live and in history (port of Android ui/TradesScreen.kt).
/// Records come from `TradesBridge.records(...)` via `TradeRecorder` / `TradeStore`; never recomputed here.
struct TradesView: View {
    @ObservedObject private var recorder = TradeRecorder.shared
    let onCloseTrade: () -> Void
    let onJournalTrade: (_ day: String, _ stop: Double?) -> Void

    @State private var selectedHistory: TradeRecordDTO?

    var body: some View {
        let trades = recorder.ui
        let history = recorder.history(excludeDay: trades.day.isEmpty ? nil : trades.day)

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if trades.practice {
                    Banner(
                        text: "Replay is practice — trades here are kept in memory only and never saved to disk.",
                        color: Ink.done
                    )
                }

                if let open = trades.openTrade {
                    OpenTradeCard(
                        trade: open,
                        currentSpot: trades.currentSpot,
                        guardState: trades.stopGuardState,
                        guardMessage: trades.stopGuardMessage,
                        onCloseTrade: onCloseTrade
                    )
                }

                LabelText("TODAY\(trades.day.isEmpty ? "" : " · \(trades.day)")")
                if !trades.closedToday.isEmpty {
                    ForEach(trades.closedToday) { rec in
                        ClosedTradeCard(
                            trade: rec,
                            onJournal: trades.practice ? nil : { onJournalTrade(rec.day, rec.stop) }
                        )
                    }
                } else if trades.openTrade == nil {
                    TradeCard {
                        Text("No trade logged today")
                            .font(.headline)
                            .foregroundStyle(Ink.text)
                        Text("Tap I entered on a GO to start a trade record. Every alert, level, and exit will appear here from entry to exit.")
                            .font(.footnote)
                            .foregroundStyle(Ink.muted)
                    }
                }

                LabelText("HISTORY\(history.isEmpty ? "" : " (\(history.count))")")
                    .padding(.top, 4)
                if history.isEmpty {
                    TradeCard {
                        Text("No past trades yet")
                            .font(.headline)
                            .foregroundStyle(Ink.text)
                        Text("Completed live trades are stored on this phone day by day (Application Support/trades/<day>.jsonl). Tap any past trade to inspect its full timeline or open it in Journal.")
                            .font(.footnote)
                            .foregroundStyle(Ink.muted)
                    }
                } else {
                    ForEach(history) { rec in
                        HistoryRow(trade: rec) {
                            selectedHistory = rec
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .sheet(item: $selectedHistory) { rec in
            HistoryDetailSheet(
                trade: rec,
                onDismiss: { selectedHistory = nil },
                onJournal: {
                    let day = rec.day
                    let stop = rec.stop
                    selectedHistory = nil
                    onJournalTrade(day, stop)
                }
            )
            .presentationDetents([.large])
            .presentationDragIndicator(.visible)
        }
    }
}

private struct OpenTradeCard: View {
    let trade: TradeRecordDTO
    let currentSpot: Double?
    let guardState: String?
    let guardMessage: String?
    let onCloseTrade: () -> Void

    var body: some View {
        let sign: Double = trade.isLong ? 1.0 : -1.0
        let livePts = trade.livePts
        let color = ptsColor(livePts)
        let distStop: Double? = {
            guard let currentSpot, let stop = trade.stop else { return nil }
            return r1(sign * (currentSpot - stop))
        }()
        let distTarget: Double? = {
            guard let currentSpot, let target = trade.target else { return nil }
            return r1(sign * (target - currentSpot))
        }()
        let borderColor: Color = {
            switch guardState {
            case "STOP_HIT": return Ink.stop
            case "STOP_TOUCHED", "TIME_CHECK": return Ink.warn
            default: return color.opacity(0.6)
            }
        }()

        TradeCard(border: borderColor) {
            HStack(spacing: 8) {
                Circle().fill(color).frame(width: 8, height: 8)
                LabelText("OPEN TRADE · \(trade.side)")
                Spacer()
                Text("Held \(trade.heldMin) min")
                    .font(.numbers(12))
                    .foregroundStyle(Ink.done)
            }

            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(livePts.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "— pts")
                        .font(.numbers(32, .black))
                        .foregroundStyle(color)
                        .minimumScaleFactor(0.7)
                        .lineLimit(1)
                    Text("Entry \(Fmt.inr(trade.entry)) · Spot \(currentSpot.map { Fmt.inr($0) } ?? "—")")
                        .font(.numbers(12, .regular))
                        .foregroundStyle(Ink.muted)
                }
                Spacer(minLength: 8)
                GuardBadge(state: guardState)
            }

            if let msg = guardMessage, !msg.isEmpty, let gs = guardState, gs != "OK" {
                Banner(text: msg, color: gs == "STOP_HIT" ? Ink.stop : Ink.warn)
            }

            HStack(spacing: 8) {
                LevelBox(label: "ENTRY", value: Fmt.inr(trade.entry), color: Ink.text, sub: nil)
                LevelBox(
                    label: "STOP",
                    value: Fmt.inr(trade.stop),
                    color: Ink.stop,
                    sub: distStop.map { $0 <= 0 ? "hit (\(Fmt.num($0)))" : "\(Fmt.num($0)) pts away" }
                )
                LevelBox(
                    label: "TARGET",
                    value: Fmt.inr(trade.target),
                    color: Ink.go,
                    sub: distTarget.map { $0 <= 0 ? "reached" : "\(Fmt.num($0)) pts away" }
                )
            }
            .fixedSize(horizontal: false, vertical: true)

            HStack(spacing: 8) {
                StatChip(label: "MFE", value: trade.mfe.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "—", color: Ink.go)
                StatChip(label: "MAE", value: trade.mae.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "—", color: Ink.stop)
                StatChip(label: "IN", value: Fmt.clock(trade.enteredAt), color: Ink.text)
            }

            PlanFlagRow(plan: trade.followedPlan)

            if !trade.timeline.isEmpty {
                Divider().overlay(Ink.line).padding(.vertical, 2)
                LabelText("TIMELINE")
                TimelineList(steps: trade.timeline)
            }

            Button(action: onCloseTrade) {
                Text("I'm out · close the trade")
                    .font(.headline)
                    .foregroundStyle(Ink.text)
                    .frame(maxWidth: .infinity, minHeight: 50)
            }
            .buttonStyle(.bordered)
            .tint(Ink.muted)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .padding(.top, 2)
        }
    }
}

private struct ClosedTradeCard: View {
    let trade: TradeRecordDTO
    let onJournal: (() -> Void)?

    var body: some View {
        let resColor = resultColor(trade.result)
        let color = ptsColor(trade.pts)

        TradeCard(border: resColor.opacity(0.45)) {
            HStack {
                Text("\(trade.side) · \(Fmt.clock(trade.enteredAt))→\(trade.exitedAt.map { Fmt.clock($0) } ?? "?")")
                    .font(.numbers(14, .bold))
                    .foregroundStyle(Ink.text)
                Spacer()
                ResultPill(result: trade.result)
            }

            HStack(alignment: .bottom) {
                Text(trade.pts.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "— pts")
                    .font(.numbers(26, .black))
                    .foregroundStyle(color)
                Spacer()
                Text("Held \(trade.heldMin) min")
                    .font(.numbers(12))
                    .foregroundStyle(Ink.muted)
            }

            HStack(spacing: 8) {
                LevelBox(label: "ENTRY", value: Fmt.inr(trade.entry), color: Ink.text, sub: nil)
                LevelBox(label: "STOP", value: Fmt.inr(trade.stop), color: Ink.stop, sub: nil)
                LevelBox(label: "TARGET", value: Fmt.inr(trade.target), color: Ink.go, sub: nil)
                LevelBox(label: "EXIT", value: Fmt.inr(trade.exitSpot), color: resColor, sub: nil)
            }

            HStack(spacing: 8) {
                StatChip(label: "MFE", value: trade.mfe.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "—", color: Ink.go)
                StatChip(label: "MAE", value: trade.mae.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "—", color: Ink.stop)
            }

            PlanFlagRow(plan: trade.followedPlan)

            if !trade.timeline.isEmpty {
                Divider().overlay(Ink.line).padding(.vertical, 2)
                LabelText("TIMELINE")
                TimelineList(steps: trade.timeline)
            }

            if let onJournal {
                Button(action: onJournal) {
                    Text("Journal this trade")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Ink.done)
                        .frame(maxWidth: .infinity, minHeight: 46)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.plain)
                .padding(.top, 2)
            }
        }
    }
}

private struct HistoryRow: View {
    let trade: TradeRecordDTO
    let onTap: () -> Void

    var body: some View {
        let shownPts = trade.displayPts
        let color = ptsColor(shownPts)

        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 8) {
                            Text(trade.day)
                                .font(.numbers(14, .bold))
                                .foregroundStyle(Ink.text)
                            Text(trade.side)
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(trade.isLong ? Ink.up : Ink.down)
                            ResultPill(result: trade.result)
                        }
                        Text("\(Fmt.clock(trade.enteredAt))→\(trade.exitedAt.map { Fmt.clock($0) } ?? "open") · \(trade.heldMin) min")
                            .font(.caption)
                            .foregroundStyle(Ink.faint)
                    }
                    Spacer(minLength: 6)
                    Text(shownPts.map { TradeLog.shared.signed(pts: $0) } ?? "—")
                        .font(.numbers(18, .bold))
                        .foregroundStyle(color)
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(Ink.faint)
                }
                PlanFlagRow(plan: trade.followedPlan)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Ink.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}

private struct HistoryDetailSheet: View {
    let trade: TradeRecordDTO
    let onDismiss: () -> Void
    let onJournal: () -> Void

    var body: some View {
        ZStack {
            Ink.surface.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(trade.day) · \(trade.side)")
                                .font(.title2.weight(.black))
                                .foregroundStyle(Ink.text)
                            Text("\(Fmt.clock(trade.enteredAt)) → \(trade.exitedAt.map { Fmt.clock($0) } ?? "open") · \(trade.heldMin) min")
                                .font(.footnote)
                                .foregroundStyle(Ink.muted)
                        }
                        Spacer()
                        Button(action: onDismiss) {
                            Image(systemName: "xmark")
                                .font(.body.weight(.semibold))
                                .foregroundStyle(Ink.muted)
                                .padding(8)
                        }
                        .accessibilityLabel("Close")
                    }

                    HStack(spacing: 10) {
                        Text(trade.displayPts.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "— pts")
                            .font(.numbers(28, .black))
                            .foregroundStyle(ptsColor(trade.displayPts))
                        ResultPill(result: trade.result)
                    }

                    HStack(spacing: 8) {
                        LevelBox(label: "ENTRY", value: Fmt.inr(trade.entry), color: Ink.text, sub: nil)
                        LevelBox(label: "STOP", value: Fmt.inr(trade.stop), color: Ink.stop, sub: nil)
                        LevelBox(label: "TARGET", value: Fmt.inr(trade.target), color: Ink.go, sub: nil)
                        LevelBox(label: "EXIT", value: Fmt.inr(trade.exitSpot), color: resultColor(trade.result), sub: nil)
                    }

                    HStack(spacing: 8) {
                        StatChip(label: "MFE", value: trade.mfe.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "—", color: Ink.go)
                        StatChip(label: "MAE", value: trade.mae.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "—", color: Ink.stop)
                    }

                    PlanFlagRow(plan: trade.followedPlan)

                    if !trade.timeline.isEmpty {
                        Divider().overlay(Ink.line)
                        LabelText("TIMELINE")
                        TimelineList(steps: trade.timeline)
                    }

                    Button(action: onJournal) {
                        Text("Journal this trade")
                            .font(.body.weight(.bold))
                            .foregroundStyle(Ink.bg)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .background(Ink.go, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 4)
                }
                .padding(.horizontal, 20)
                .padding(.top, 20)
                .padding(.bottom, 32)
            }
            .scrollIndicators(.hidden)
        }
    }
}

private struct TimelineList: View {
    let steps: [TradeRecordDTO.TimelineStepDTO]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(steps.enumerated()), id: \.offset) { _, step in
                let dotColor = timelineColor(step)
                HStack(alignment: .top, spacing: 8) {
                    Text(Fmt.clock(step.at))
                        .font(.numbers(12, .regular))
                        .foregroundStyle(Ink.muted)
                        .frame(width: 44, alignment: .leading)
                        .padding(.top, 1)
                    Circle()
                        .fill(dotColor)
                        .frame(width: 8, height: 8)
                        .padding(.top, 5)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(step.label)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(dotColor)
                        if !step.text.isEmpty {
                            Text(step.text)
                                .font(.caption)
                                .foregroundStyle(Ink.text.opacity(0.85))
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

private struct PlanFlagRow: View {
    let plan: TradeRecordDTO.FollowedPlanDTO

    var body: some View {
        HStack(spacing: 6) {
            if let inWindow = plan.inWindow {
                FlagPill(text: inWindow ? "3-min window" : "Late / off-plan", color: inWindow ? Ink.go : Ink.warn)
            }
            if let stopKept = plan.stopKept {
                FlagPill(text: stopKept ? "Stop kept" : "Stop slipped >8", color: stopKept ? Ink.go : Ink.stop)
            }
            FlagPill(text: plan.oneTradeADay ? "1/day" : "Multi-trade", color: plan.oneTradeADay ? Ink.done : Ink.warn)
        }
    }
}

private struct FlagPill: View {
    let text: String
    let color: Color

    var body: some View {
        Text(text)
            .font(.system(size: 10, weight: .bold))
            .tracking(0.3)
            .foregroundStyle(color)
            .lineLimit(1)
            .padding(.horizontal, 7)
            .padding(.vertical, 3)
            .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).stroke(color.opacity(0.45), lineWidth: 1))
    }
}

private struct ResultPill: View {
    let result: String

    var body: some View {
        let color = resultColor(result)
        Text(result)
            .font(.system(size: 10, weight: .bold))
            .tracking(0.5)
            .foregroundStyle(color)
            .padding(.horizontal, 7)
            .padding(.vertical, 2)
            .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).stroke(color.opacity(0.5), lineWidth: 1))
    }
}

private struct GuardBadge: View {
    let state: String?

    var body: some View {
        let (label, color): (String, Color) = {
            switch state {
            case "STOP_HIT": return ("STOP HIT", Ink.stop)
            case "STOP_TOUCHED": return ("STOP TOUCHED", Ink.warn)
            case "TIME_CHECK": return ("TIME CHECK", Ink.warn)
            case "OK", nil: return ("GUARD OK", Ink.go)
            case let other?: return (other, Ink.muted)
            }
        }()
        Text(label)
            .font(.system(size: 10, weight: .bold))
            .tracking(0.4)
            .foregroundStyle(color)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(color.opacity(0.5), lineWidth: 1))
    }
}

private struct LevelBox: View {
    let label: String
    let value: String
    let color: Color
    let sub: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.system(size: 9, weight: .bold))
                .tracking(1)
                .foregroundStyle(Ink.muted)
            Text(value)
                .font(.numbers(15, .bold))
                .foregroundStyle(color)
                .minimumScaleFactor(0.75)
                .lineLimit(1)
            if let sub {
                Text(sub)
                    .font(.system(size: 10))
                    .foregroundStyle(Ink.faint)
                    .lineLimit(1)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

private struct StatChip: View {
    let label: String
    let value: String
    let color: Color

    var body: some View {
        HStack {
            Text(label)
                .font(.system(size: 10, weight: .bold))
                .tracking(1)
                .foregroundStyle(Ink.muted)
            Spacer(minLength: 4)
            Text(value)
                .font(.numbers(12, .bold))
                .foregroundStyle(color)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 7)
        .frame(maxWidth: .infinity)
        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}

private struct TradeCard<Content: View>: View {
    var border: Color = Ink.line
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            content()
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(border, lineWidth: 1))
    }
}

private func r1(_ x: Double) -> Double {
    (x * 10).rounded(.toNearestOrAwayFromZero) / 10
}

private func resultColor(_ result: String) -> Color {
    switch result {
    case "TARGET", "OPEN": return Ink.go
    case "STOP": return Ink.stop
    case "TIME": return Ink.warn
    case "MANUAL": return Ink.done
    default: return Ink.muted
    }
}

private func ptsColor(_ pts: Double?) -> Color {
    guard let pts else { return Ink.muted }
    if pts > 0 { return Ink.go }
    if pts < 0 { return Ink.stop }
    return Ink.text
}

private func timelineColor(_ step: TradeRecordDTO.TimelineStepDTO) -> Color {
    switch step.kind {
    case "GO", "EXIT": return Ink.done
    case "SKIP": return Ink.muted
    case "ENTERED": return Ink.text
    case "ALERT":
        switch step.alertKind {
        case "STOP_HIT", "TRAIL_HIT": return Ink.stop
        case "STOP_TOUCHED", "TIME_CHECK", "TIME_EXIT": return Ink.warn
        case "TARGET": return Ink.go
        default: return Ink.warn
        }
    default: return Ink.muted
    }
}
