import SwiftUI

/// Practise the plan on a recorded session (port of Android ReplayCard). Same engine as live.
struct ReplayView: View {
    @EnvironmentObject var model: WatchModel
    let openDecision: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                CardBox {
                    LabelText("REPLAY A RECORDED DAY")
                    Text("Practice the plan on real sessions. The engine is the same one that will watch live.").font(.footnote).foregroundStyle(Ink.faint)
                    let r = replayState
                    HStack(spacing: 8) {
                        ForEach(model.replayDays, id: \.self) { day in
                            Chip(text: String(day.suffix(5)), selected: r?.day == day) { model.startReplay(day: day) }
                        }
                    }
                    HStack(spacing: 8) {
                        ForEach([1, 10, 30, 120], id: \.self) { s in
                            Chip(text: "\(s)×", selected: r?.speed == s) { model.setSpeed(s); if let r { model.startReplay(day: r.day, speed: s) } }
                        }
                        Spacer()
                        Chip(text: "Jump to GO", selected: false) { model.startReplay(day: r?.day ?? model.replayDays[0], speed: 1, jumpToGo: true); openDecision() }
                    }
                    if let r {
                        ProgressView(value: r.progress).tint(Ink.done)
                        HStack {
                            Text(r.finished ? "Finished" : "Playing \(r.day) · \(r.speed == 999 ? "fast-forward" : "\(r.speed)×")").font(.footnote).foregroundStyle(Ink.muted)
                            Spacer()
                            Button("Stop") { model.stopReplay() }.font(.footnote.weight(.bold)).foregroundStyle(Ink.stop)
                        }
                    }
                }
                Text("The replay drives the Decision screen with a recorded day's clock. Open Decision to practise acting within 3 minutes.")
                    .font(.footnote).foregroundStyle(Ink.faint)
                if model.ui.mode == .live {
                    Banner(text: "Live watching is on. Replay is available when the market is not being watched.", color: Ink.warn)
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 24)
        }
    }

    private var replayState: (day: String, speed: Int, progress: Double, finished: Bool)? {
        if case let .replay(day, speed, progress, finished) = model.ui.mode { return (day, speed, progress, finished) }
        return nil
    }
}
