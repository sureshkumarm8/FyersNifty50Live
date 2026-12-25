import SwiftUI
import NiftyEngine

/// NATIVE MANUAL SCREEN — decision · wall map · LONG/SHORT setups · on track? · plan the trade · trail/stop guard · journal.
struct ManualView: View {
    @EnvironmentObject var model: WatchModel
    @StateObject private var manualModel = ManualModel.shared
    let openJournal: () -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                if manualModel.manual.practice {
                    Banner(text: "Practice: a replayed day. Tickets here are not journaled.", color: Ink.done)
                }

                CardBox {
                    LabelText("MANUAL")
                    Text("Manual Trading Interface")
                        .font(.system(size: 18, weight: .bold))
                        .foregroundStyle(Ink.text)
                    Text("Waiting for market data to load snapshot.")
                        .font(.caption)
                        .foregroundStyle(Ink.muted)
                }

                Button(action: openJournal) {
                    Text("Journal · paste Kite's executed orders")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Ink.text)
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .background(Ink.bg)
    }
}

extension Comparable {
    func clamped(_ min: Self, _ max: Self) -> Self {
        return self < min ? min : (self > max ? max : self)
    }
}
