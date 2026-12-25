import SwiftUI
import NiftyEngine

/// Top bar + a side menu (the Android drawer), one screen at a time.
struct AppShell: View {
    @EnvironmentObject var model: WatchModel
    @SceneStorage("dest") private var destId = Dest.decision.rawValue
    @State private var menuOpen = false

    private var dest: Dest { Dest(rawValue: destId) ?? .decision }

    var body: some View {
        ZStack(alignment: .leading) {
            Color.clear.onAppear {
                ManualModel.shared.start()
                PaperTwinRecorder.shared.start()
                if let d = UserDefaults.standard.string(forKey: "launchDest"), Dest(rawValue: d) != nil { destId = d }
                UserDefaults.standard.removeObject(forKey: "launchDest")
            }
            Ink.bg.ignoresSafeArea()
            VStack(spacing: 0) {
                TopBar(dest: dest, menu: { withAnimation(.snappy) { menuOpen = true } })
                screen(for: dest)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            }
            if menuOpen {
                Color.black.opacity(0.45).ignoresSafeArea()
                    .onTapGesture { withAnimation(.snappy) { menuOpen = false } }
                SideMenu(selected: dest) { d in destId = d.rawValue; withAnimation(.snappy) { menuOpen = false } }
                    .transition(.move(edge: .leading))
            }
        }
    }

    @ViewBuilder
    private func screen(for d: Dest) -> some View {
        switch d {
        case .decision: DecisionView(openReplay: { destId = Dest.replay.rawValue })
        case .replay: ReplayView(openDecision: { destId = Dest.decision.rawValue })
        case .manual: ManualView(openJournal: { destId = Dest.journal.rawValue })
        case .journal: JournalView()
        case .agent: AgentView(openPaperTwin: { destId = Dest.paperTwin.rawValue })
        case .paperTwin: PaperTwinView()
        case .cockpit, .stocks, .options, .history, .preMarket, .aiLab, .vision, .paper, .webManual, .autoTrade, .nifty50Ops, .webSettings:
            WebScreen(dest: d)
        }
    }
}

private struct TopBar: View {
    @EnvironmentObject var model: WatchModel
    let dest: Dest
    let menu: () -> Void
    var body: some View {
        HStack(spacing: 12) {
            Button(action: menu) { Image(systemName: "line.3.horizontal").font(.title2).foregroundStyle(Ink.text) }
                .accessibilityLabel("Menu")
            VStack(alignment: .leading, spacing: 1) {
                Text(dest == .decision ? "Nifty50 Watch" : dest.label).font(.title2.weight(.black)).foregroundStyle(Ink.text)
                Text(dest == .decision ? "First GO only · 3 minutes · one trade" : (model.ui.decision?.title ?? ""))
                    .font(.caption).foregroundStyle(dest == .decision ? Ink.faint : (model.ui.decision?.tone.color ?? Ink.faint)).lineLimit(1)
            }
            Spacer()
            ModePill(mode: model.ui.mode)
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
    }
}

private struct ModePill: View {
    let mode: WatchUi.Mode
    var body: some View {
        let (text, color): (String, Color) = {
            switch mode {
            case .idle: return ("IDLE", Ink.faint)
            case .live: return ("LIVE", Ink.go)
            case .replay(let day, _, _, _): return ("REPLAY \(day.suffix(5))", Ink.done)
            }
        }()
        Text(text).font(.system(size: 12, weight: .bold)).tracking(1).foregroundStyle(color)
            .padding(.horizontal, 10).padding(.vertical, 6)
            .overlay(Capsule().stroke(color.opacity(0.7), lineWidth: 1.5))
    }
}

private struct SideMenu: View {
    let selected: Dest
    let pick: (Dest) -> Void
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 4) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Nifty50 Watch").font(.title3.weight(.black)).foregroundStyle(Ink.text)
                    Text("Read-only · you place orders in Paytm").font(.caption).foregroundStyle(Ink.muted)
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .padding(.bottom, 8)
                ForEach(Dest.Group.allCases, id: \.self) { g in
                    let items = Dest.allCases.filter { $0.group == g && $0.inMenu }
                    if !items.isEmpty {
                        LabelText(g.rawValue).padding(.top, 12).padding(.leading, 12)
                        ForEach(items) { d in
                            Button { pick(d) } label: {
                                HStack(spacing: 14) {
                                    Image(systemName: d.icon).frame(width: 24)
                                    Text(d.label).font(.body.weight(.medium))
                                    Spacer()
                                    if d.needsMac {
                                        Text("Mac").font(.system(size: 9, weight: .bold)).tracking(0.5).foregroundStyle(Ink.muted)
                                            .padding(.horizontal, 5).padding(.vertical, 1)
                                            .overlay(RoundedRectangle(cornerRadius: 6).stroke(Ink.line, lineWidth: 1))
                                    }
                                }
                                .foregroundStyle(d == selected ? Ink.go : Ink.text)
                                .padding(.horizontal, 12).padding(.vertical, 11)
                                .background(d == selected ? Ink.go.opacity(0.12) : .clear, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }.buttonStyle(.plain)
                        }
                    }
                }
                Divider().overlay(Ink.line).padding(.vertical, 12)
                Text("\"Mac\" screens use the Mac's local server and are limited from the phone.").font(.footnote).foregroundStyle(Ink.faint)
                    .padding(.horizontal, 12)
            }
            .padding(16)
        }
        .frame(width: 300)
        .frame(maxHeight: .infinity)
        .background(Ink.surface.ignoresSafeArea())
    }
}
