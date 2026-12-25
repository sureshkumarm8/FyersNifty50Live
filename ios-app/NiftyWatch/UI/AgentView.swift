import SwiftUI
import NiftyEngine

/// AGENT SCREEN — brief, GO explanation, review, weekly health, paper twin.
struct AgentView: View {
    @EnvironmentObject var model: WatchModel
    @State private var reports: AgentReportsState?
    @State private var loadingState = ""
    @State private var refreshTimer: Timer?
    let openPaperTwin: () -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                if let reports = reports {
                    // Brief card
                    if case .data(let brief) = reports.brief {
                        BriefCard(report: brief)
                    } else {
                        PlaceholderCard(title: "BRIEF", status: reports.brief.status.description)
                    }

                    // GO explanation card
                    if case .data(let go) = reports.go {
                        GoCard(report: go)
                    } else {
                        PlaceholderCard(title: "GO EXPLANATION", status: reports.go.status.description)
                    }

                    // Review card
                    if case .data(let review) = reports.review {
                        ReviewCard(report: review)
                    } else {
                        PlaceholderCard(title: "REVIEW", status: reports.review.status.description)
                    }

                    // Health card
                    if case .data(let health) = reports.health {
                        HealthCard(report: health)
                    } else {
                        PlaceholderCard(title: "HEALTH", status: reports.health.status.description)
                    }

                    // Paper card link
                    Button(action: openPaperTwin) {
                        HStack {
                            Text("Paper Twin Scoreboard →")
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(Ink.text)
                            Spacer()
                            Image(systemName: "arrow.right")
                                .foregroundStyle(Ink.muted)
                        }
                        .padding(16)
                        .frame(maxWidth: .infinity)
                        .background(Ink.surface, in: RoundedRectangle(cornerRadius: 20))
                        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Ink.line, lineWidth: 1))
                    }
                } else {
                    PlaceholderCard(title: "AGENT", status: loadingState)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .background(Ink.bg)
        .onAppear {
            fetchReports()
            startRefreshTimer()
        }
        .onDisappear {
            refreshTimer?.invalidate()
        }
    }

    private func fetchReports() {
        Task {
            do {
                // Fetch agent reports off-main thread with 2-min throttle
                // This would call SyncClient.shared.reportJSON with appropriate filtering
                // For now, placeholder implementation
                loadingState = "Fetching from Mac..."
            } catch {
                loadingState = "Error: \(error.localizedDescription)"
            }
        }
    }

    private func startRefreshTimer() {
        refreshTimer?.invalidate()
        refreshTimer = Timer.scheduledTimer(withTimeInterval: 120, repeats: false) { _ in
            fetchReports()
        }
    }
}

private struct BriefCard: View {
    let report: BriefReport
    var body: some View {
        CardBox {
            LabelText("BRIEF", color: Ink.muted)
            Text(report.title ?? "Brief from the Mac")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(Ink.text)
            if let summary = report.summary {
                Text(summary)
                    .font(.caption)
                    .foregroundStyle(Ink.muted)
            }
        }
    }
}

private struct GoCard: View {
    let report: GoReport
    var body: some View {
        CardBox {
            LabelText("GO EXPLANATION", color: Ink.muted)
            if let explanation = report.explanation {
                Text(explanation)
                    .font(.system(size: 14, weight: .regular))
                    .foregroundStyle(Ink.text)
                if let confidence = report.confidence {
                    HStack {
                        Text("Confidence")
                            .font(.caption)
                            .foregroundStyle(Ink.muted)
                        Spacer()
                        Text("\(Fmt.num(confidence * 100))%")
                            .font(.numbers(13))
                            .foregroundStyle(Ink.go)
                    }
                }
            } else {
                Text("No GO explanation yet")
                    .font(.caption)
                    .foregroundStyle(Ink.faint)
            }
        }
    }
}

private struct ReviewCard: View {
    let report: ReviewReport
    var body: some View {
        CardBox {
            LabelText("REVIEW", color: Ink.muted)
            Text(report.title ?? "Review from the Mac")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(Ink.text)
        }
    }
}

private struct HealthCard: View {
    let report: HealthReport
    var body: some View {
        CardBox {
            LabelText("WEEKLY HEALTH", color: Ink.muted)
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(report.title ?? "System Health")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Ink.text)
                    if let driftAlarm = report.driftAlarm, driftAlarm {
                        Text("⚠️ Drift alarm")
                            .font(.caption)
                            .foregroundStyle(Ink.stop)
                    }
                }
                Spacer()
                if report.isStale {
                    Text("Stale data")
                        .font(.caption)
                        .foregroundStyle(Ink.faint)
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

// MARK: - Agent Report Models (simplified)

struct AgentReportsState {
    enum Result<T> {
        case data(T)
        case missing
        case error(String)

        var status: AgentReportStatus {
            switch self {
            case .data: return .loaded
            case .missing: return .missing
            case .error: return .error
            }
        }
    }

    var brief: Result<BriefReport> = .missing
    var go: Result<GoReport> = .missing
    var review: Result<ReviewReport> = .missing
    var health: Result<HealthReport> = .missing
}

enum AgentReportStatus: Equatable {
    case loaded, missing, error
    var description: String {
        switch self {
        case .loaded: return "Loaded"
        case .missing: return "Mac hasn't sent this yet"
        case .error: return "Error fetching"
        }
    }
}

struct BriefReport {
    let title: String?
    let summary: String?
}

struct GoReport {
    let explanation: String?
    let confidence: Double?
}

struct ReviewReport {
    let title: String?
}

struct HealthReport {
    let title: String?
    let driftAlarm: Bool?
    let isStale: Bool
}
