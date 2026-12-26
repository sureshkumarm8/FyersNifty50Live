import SwiftUI
import NiftyEngine

/// TODAY'S DECISION — the one answer (port of Android ui/HomeScreen.kt).
struct DecisionView: View {
    @EnvironmentObject var model: WatchModel
    let openReplay: () -> Void
    var openTrades: () -> Void = {}

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                let ui = model.ui
                if let d = ui.decision {
                    DecisionHero(d: d, now: ui.now)
                    if d.state == .go || d.state == .inTrade || (d.state == .missed && d.go != nil) { LevelsGrid(d: d, now: ui.now) }
                    if let open = ui.openTrade { OpenTradeBanner(trade: open, onClick: openTrades) }
                    ActionRow(d: d, goSkippedBarAt: ui.goSkippedBarAt)
                } else {
                    IdleCard(openReplay: openReplay)
                }
                MarketCard(ui: ui)
                DecisionWallMap()
            }
            .padding(.horizontal, 16).padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
    }
}

private struct IdleCard: View {
    let openReplay: () -> Void
    var body: some View {
        CardBox {
            LabelText("TODAY'S DECISION")
            Text("Not watching").font(.title.weight(.black)).foregroundStyle(Ink.wait)
            Text("Live watching starts with the market. To practise, replay a recorded day.").font(.subheadline).foregroundStyle(Ink.muted)
            Button("Replay a day", action: openReplay).buttonStyle(.borderedProminent).tint(Ink.done).padding(.top, 4)
        }
    }
}

func stateWord(_ d: DayDecision) -> String {
    switch d.state {
    case .go: return "GO \(d.go?.side.name ?? "")"
    case .waiting: return "WAIT"
    case .missed, .noTrade: return "NO TRADE"
    case .inTrade: return "IN TRADE"
    case .done: return "DONE"
    case .noData: return "NO DATA"
    case .pre: return "PRE-OPEN"
    case .closed: return "CLOSED"
    default: return d.state.name
    }
}

/// The grid shows the levels and the chase limit; the hero keeps the instructions.
private func heroLines(_ d: DayDecision) -> [String] {
    guard d.state == .go || d.state == .inTrade else { return d.lines }
    return d.lines.filter { !$0.contains(" · entry ") && !$0.contains(" · stop ") && !$0.hasPrefix("Enter only if") }
}

struct DecisionHero: View {
    let d: DayDecision
    let now: Int64
    @State private var glow = false

    var body: some View {
        let tone = d.tone.color
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Circle().fill(tone).frame(width: 8, height: 8)
                LabelText("TODAY'S DECISION")
                Spacer()
                Text("as of \(Fmt.clock(now, seconds: true)) IST").font(.system(size: 11, weight: .medium)).foregroundStyle(Ink.faint)
            }
            Text(Fmt.dayLabel(now)).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.text.opacity(0.75)).padding(.leading, 16)
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(stateWord(d)).font(.system(size: 44, weight: .black)).foregroundStyle(tone).minimumScaleFactor(0.6).lineLimit(1)
                    Text(d.state == .go && d.go != nil ? "Act by \(Fmt.clock(d.go!.validUntil, seconds: true))" : d.title)
                        .font(.headline).foregroundStyle(Ink.text)
                }
                Spacer()
                if d.state == .go, let g = d.go {
                    CountdownRing(msLeft: g.validUntil - now, totalMs: Plan.shared.GO_VALID_MS, tone: tone)
                }
            }
            ForEach(Array(heroLines(d).enumerated()), id: \.offset) { _, line in
                HStack(alignment: .top, spacing: 8) {
                    Text("•").foregroundStyle(tone)
                    Text(line).font(.subheadline).foregroundStyle(Ink.text.opacity(0.86))
                }
            }.padding(.top, 2)
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            LinearGradient(colors: [tone.opacity(glow ? (d.state == .go ? 0.42 : 0.24) : 0.18), Ink.surface], startPoint: .top, endPoint: .bottom),
            in: RoundedRectangle(cornerRadius: 22, style: .continuous)
        )
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(tone.opacity(0.55), lineWidth: 1))
        .animation(.easeInOut(duration: 0.5), value: d.tone.name)
        .onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever(autoreverses: true)) { glow = true } }
    }
}

struct CountdownRing: View {
    let msLeft: Int64
    let totalMs: Int64
    let tone: Color
    var body: some View {
        let left = max(msLeft, 0)
        let frac = min(max(Double(left) / Double(totalMs), 0), 1)
        let ring = left < 60_000 ? Ink.warn : tone
        ZStack {
            Circle().stroke(Ink.line, lineWidth: 9)
            Circle().trim(from: 0, to: frac).stroke(ring, style: StrokeStyle(lineWidth: 9, lineCap: .round)).rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text("\(left / 60_000):\(String(format: "%02d", (left % 60_000) / 1000))").font(.numbers(24, .black)).foregroundStyle(ring)
                Text("TO ACT").font(.system(size: 9, weight: .bold)).tracking(1).foregroundStyle(Ink.muted)
            }
        }
        .frame(width: 96, height: 96)
        .accessibilityLabel("\(left / 60_000) minutes \((left % 60_000) / 1000) seconds to act")
    }
}

private struct Level: View {
    let label: String
    let value: String
    let color: Color
    var sub: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            LabelText(label)
            Text(value).font(.numbers(26, .bold)).foregroundStyle(color).minimumScaleFactor(0.7).lineLimit(1)
            if let sub { Text(sub).font(.caption).foregroundStyle(Ink.faint) }
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

struct LevelsGrid: View {
    let d: DayDecision
    let now: Int64
    var body: some View {
        let t = d.ticket, g = d.go
        if let side = t?.side ?? g?.side {
            let entry = t?.entry.value ?? g?.entry
            let stop = t?.stop.value ?? g?.stop
            let target = t?.target.value ?? g?.target
            let r1 = { (x: Double) in (x * 10).rounded(.toNearestOrAwayFromZero) / 10 }
            VStack(spacing: 10) {
                HStack(spacing: 10) {
                    Level(label: "ENTRY", value: Fmt.inr(entry), color: Ink.text, sub: g != nil && t == nil ? "\(side.name) off \(Fmt.inr(g!.wall))" : side.name)
                    Level(label: "STOP", value: Fmt.inr(stop), color: Ink.stop, sub: entry.flatMap { e in stop.map { "risk \(Fmt.num(r1(abs(e - $0)))) pts" } })
                }
                HStack(spacing: 10) {
                    Level(label: "TARGET", value: Fmt.inr(target), color: Ink.go, sub: entry.flatMap { e in target.map { "+\(Fmt.num(r1(abs($0 - e)))) pts" } })
                    if d.state == .go, let g {
                        Level(label: "ENTER ONLY IF", value: "\(side.isLong ? "≤" : "≥") \(Fmt.inr(g.chaseLimit))", color: Ink.warn, sub: "until \(Fmt.clock(g.validUntil, seconds: true))")
                    } else {
                        let exitAt: Int64? = t.map { tk in (d.onPlan.value == true && g != nil) ? g!.timeExitAt : tk.loggedAt + Plan.shared.TIME_EXIT_MS } ?? g?.timeExitAt
                        Level(label: "TIME EXIT", value: exitAt.map { Fmt.clock($0) } ?? "?", color: exitAt.map { now >= $0 } == true ? Ink.warn : Ink.done, sub: "if neither is hit")
                    }
                }
            }
        }
    }
}

private struct OpenTradeBanner: View {
    let trade: TradeRecordDTO
    let onClick: () -> Void

    var body: some View {
        let color: Color = {
            guard let livePts = trade.livePts else { return Ink.done }
            if livePts > 0 { return Ink.go }
            if livePts < 0 { return Ink.stop }
            return Ink.text
        }()
        let ptsLabel = trade.livePts.map { "\(TradeLog.shared.signed(pts: $0)) pts" } ?? "live"
        Button(action: onClick) {
            HStack(spacing: 10) {
                Circle().fill(color).frame(width: 8, height: 8)
                Text("Open trade · \(ptsLabel) · \(trade.heldMin) min")
                    .font(.numbers(14, .bold))
                    .foregroundStyle(color)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Spacer()
                Text("View →")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Ink.text)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(color.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(color.opacity(0.55), lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}

/// Entered / Skip on the GO (one choice per GO), "I'm out" in a trade.
struct ActionRow: View {
    @EnvironmentObject var model: WatchModel
    let d: DayDecision
    let goSkippedBarAt: Int64?
    var body: some View {
        let skipped = d.go.map { goSkippedBarAt == $0.barAt } == true && d.ticket == nil
        if skipped {
            VStack(alignment: .leading, spacing: 2) {
                Text("Skipped · following the plan").font(.subheadline.weight(.bold)).foregroundStyle(Ink.done)
                Text("One choice per GO. Recorded for today's paper twin.").font(.caption).foregroundStyle(Ink.muted)
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Ink.done.opacity(0.45)))
        } else if d.state == .go, let g = d.go {
            HStack(spacing: 10) {
                Button { model.logTrade(side: g.side, entry: g.entry, stop: g.stop, target: g.target) } label: {
                    Text("I entered").font(.headline).frame(maxWidth: .infinity, minHeight: 54)
                }.buttonStyle(.borderedProminent).tint(Ink.go).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                Button { model.skipGo() } label: {
                    Text("Skip").font(.headline).foregroundStyle(Ink.text).frame(maxWidth: .infinity, minHeight: 54)
                }.buttonStyle(.bordered).tint(Ink.muted).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
        } else if d.state == .inTrade {
            Button { model.closeTrade() } label: {
                Text("I'm out · close the trade").font(.headline).foregroundStyle(Ink.text).frame(maxWidth: .infinity, minHeight: 50)
            }.buttonStyle(.bordered).tint(Ink.muted)
        }
    }
}

struct MarketCard: View {
    let ui: WatchUi
    var body: some View {
        CardBox {
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    LabelText("NIFTY 50")
                    Text(Fmt.price(ui.spot)).font(.numbers(30, .bold)).foregroundStyle(Ink.text)
                }
                Spacer()
                if let s = ui.spot, let o = ui.open {
                    let chg = s - o
                    Text("\(chg >= 0 ? "▲" : "▼") \(String(format: "%.1f", abs(chg))) vs open").font(.numbers(14)).foregroundStyle(chg >= 0 ? Ink.up : Ink.down).padding(.bottom, 6)
                }
            }
            Sparkline(ui: ui).frame(height: 120)
            HStack(spacing: 10) {
                WallChip(label: "FLOOR · PUTS", strike: ui.walls?.floor.value, chg: ui.walls?.floorOIChangePct.value, color: Ink.up)
                WallChip(label: "CEILING · CALLS", strike: ui.walls?.ceiling.value, chg: ui.walls?.ceilingOIChangePct.value, color: Ink.down)
            }
            let age = ui.decision?.dataAgeSec.value
            Text("\(ui.ticksToday) readings today\(age.map { " · last \($0)s ago" } ?? "")").font(.caption).foregroundStyle((age ?? 0) > 90 ? Ink.warn : Ink.faint)
        }
    }
}

private struct WallChip: View {
    let label: String
    let strike: Double?
    let chg: Double?
    let color: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.system(size: 10, weight: .bold)).tracking(1.2).foregroundStyle(Ink.muted)
            HStack(alignment: .lastTextBaseline, spacing: 8) {
                Text(strike.map { Fmt.inr($0) } ?? "—").font(.numbers(20, .bold)).foregroundStyle(color)
                if let chg { Text("\(chg > 0 ? "+" : "")\(Fmt.num(chg))%").font(.numbers(12)).foregroundStyle(chg >= 0 ? Ink.text.opacity(0.7) : Ink.warn) }
            }
            Text(chg == nil ? "writers ?" : (chg! >= 0 ? "writers adding" : "writers leaving")).font(.caption).foregroundStyle(Ink.faint)
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// 1-min closes with the floor/ceiling and today's GO levels drawn across.
struct Sparkline: View {
    let ui: WatchUi
    var body: some View {
        Canvas { ctx, size in
            let pts = ui.sparkline
            guard pts.count >= 2 else { return }
            let g = ui.firstGo
            let levels = [ui.walls?.floor.value, ui.walls?.ceiling.value, g?.stop, g?.target].compactMap { $0 }
            let lo = (pts + levels).min()! - 5, hi = (pts + levels).max()! + 5
            let y = { (v: Double) in size.height * (1 - (v - lo) / (hi - lo)) }
            let dx = size.width / CGFloat(pts.count - 1)
            func hline(_ v: Double?, _ color: Color, dash: Bool, width: CGFloat) {
                guard let v else { return }
                var p = Path(); p.move(to: CGPoint(x: 0, y: y(v))); p.addLine(to: CGPoint(x: size.width, y: y(v)))
                ctx.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: width, dash: dash ? [5, 4] : []))
            }
            hline(ui.walls?.floor.value, Ink.up.opacity(0.6), dash: true, width: 1)
            hline(ui.walls?.ceiling.value, Ink.down.opacity(0.6), dash: true, width: 1)
            hline(g?.stop, Ink.stop.opacity(0.8), dash: false, width: 0.8)
            hline(g?.target, Ink.go.opacity(0.8), dash: false, width: 0.8)
            var path = Path()
            for (i, v) in pts.enumerated() { let pt = CGPoint(x: CGFloat(i) * dx, y: y(v)); i == 0 ? path.move(to: pt) : path.addLine(to: pt) }
            var fill = path; fill.addLine(to: CGPoint(x: size.width, y: size.height)); fill.addLine(to: CGPoint(x: 0, y: size.height)); fill.closeSubpath()
            ctx.fill(fill, with: .linearGradient(Gradient(colors: [Ink.done.opacity(0.22), .clear]), startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
            ctx.stroke(path, with: .color(Ink.done), style: StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round))
            let last = CGPoint(x: CGFloat(pts.count - 1) * dx, y: y(pts.last!))
            ctx.fill(Path(ellipseIn: CGRect(x: last.x - 3, y: last.y - 3, width: 6, height: 6)), with: .color(Ink.done))
        }
    }
}
