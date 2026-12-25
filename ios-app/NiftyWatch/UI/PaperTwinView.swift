import SwiftUI
import NiftyEngine

/// PAPER TWIN SCREEN — today's card, 10-session scoreboard, merged with Mac's paper report.
struct PaperTwinView: View {
    @EnvironmentObject var model: WatchModel
    @State private var todayCard: PaperTodayCard?
    @State private var scoreboard: [PaperScoreboardRow] = []
    @State private var loadingState = ""

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                if let today = todayCard {
                    TodayCard(card: today)
                } else {
                    PlaceholderCard(title: "TODAY'S PAPER", status: loadingState)
                }

                if !scoreboard.isEmpty {
                    ScoreboardCard(rows: scoreboard)
                } else {
                    PlaceholderCard(title: "10-SESSION SCOREBOARD", status: "No sessions yet")
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .background(Ink.bg)
        .onAppear {
            loadPaperData()
        }
    }

    private func loadPaperData() {
        Task {
            do {
                // Load from Application Support/paper/<day>.json (LIVE mode only)
                // Merge with Mac's paper report (Mac wins per day)
                loadingState = "Loading paper data..."
                // Placeholder for actual implementation
            } catch {
                loadingState = "Error: \(error.localizedDescription)"
            }
        }
    }
}

private struct TodayCard: View {
    let card: PaperTodayCard
    var body: some View {
        CardBox {
            LabelText("TODAY'S PAPER", color: Ink.muted)
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(card.title)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Ink.text)
                    if let summary = card.summary {
                        Text(summary)
                            .font(.caption)
                            .foregroundStyle(Ink.muted)
                    }
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text(Fmt.inr(card.pnl))
                        .font(.numbers(16, .bold))
                        .foregroundStyle(card.pnl >= 0 ? Ink.go : Ink.stop)
                    Text("\(card.trades) trades")
                        .font(.caption)
                        .foregroundStyle(Ink.muted)
                }
            }
        }
    }
}

private struct ScoreboardCard: View {
    let rows: [PaperScoreboardRow]
    var body: some View {
        CardBox {
            LabelText("10-SESSION SCOREBOARD", color: Ink.muted)
            VStack(alignment: .leading, spacing: 8) {
                // Header
                HStack(spacing: 8) {
                    Text("Date")
                        .font(.caption)
                        .foregroundStyle(Ink.muted)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Text("PNL")
                        .font(.caption)
                        .foregroundStyle(Ink.muted)
                        .frame(width: 60, alignment: .trailing)
                    Text("Trades")
                        .font(.caption)
                        .foregroundStyle(Ink.muted)
                        .frame(width: 60, alignment: .trailing)
                }
                Divider().background(Ink.line)
                // Rows
                ForEach(rows, id: \.date) { row in
                    HStack(spacing: 8) {
                        Text(row.date)
                            .font(.caption)
                            .foregroundStyle(Ink.text)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text(Fmt.inr(row.pnl))
                            .font(.numbers(13, .semibold))
                            .foregroundStyle(row.pnl >= 0 ? Ink.go : Ink.stop)
                            .frame(width: 60, alignment: .trailing)
                        Text("\(row.trades)")
                            .font(.numbers(13))
                            .foregroundStyle(Ink.muted)
                            .frame(width: 60, alignment: .trailing)
                    }
                }
            }
        }
    }
}

private struct PlaceholderCard: View {
    let title: String
    let status: String
    var body: some View {
        CardBox {
            LabelText(title, color: Ink.muted)
            Text(status.isEmpty ? "Loading…" : status)
                .font(.caption)
                .foregroundStyle(Ink.faint)
        }
    }
}

// MARK: - Paper Twin Models

struct PaperTodayCard {
    let title: String
    let summary: String?
    let pnl: Double
    let trades: Int
}

struct PaperScoreboardRow {
    let date: String
    let pnl: Double
    let trades: Int
}
