import SwiftUI
import NiftyEngine

/// The wall map under the Nifty card on Decision (Android HomeScreen: `manual.snapshot?.let { WallMapCard(it) }`).
struct DecisionWallMap: View {
    @ObservedObject private var manual = ManualModel.shared
    var body: some View {
        if let s = manual.ui.snapshot { WallMapCard(s: s) }
    }
}

/// Today's 1-min closes with floor/ceiling steps and setup markers, then the per-strike OI for a window
/// (port of Android ui/manual/ManualScreen.kt WallMapCard).
struct WallMapCard: View {
    let s: ManualSnapshot
    @State private var windowId = OiWindow.m5.id

    private var window: OiWindow { OiWindow.entries.first { $0.id == windowId } ?? .m5 }

    var body: some View {
        CardBox {
            LabelText("WALL MAP")
            let rows = Array(s.rows.suffix(150))
            if rows.count < 2 {
                Text("Building the chart…").font(.footnote).foregroundStyle(Ink.faint)
            } else {
                WallChart(rows: rows).frame(height: 170).padding(.horizontal, -WallChart.overhang)
            }
            Text("● GO confirmation  ○ blocked  ✕ wall failed  ▬ floor  ▬ ceiling").font(.system(size: 10)).foregroundStyle(Ink.faint)
            HStack(spacing: 6) {
                ForEach(OiWindow.entries.filter { $0 != OiWindow.m30 }, id: \.id) { w in
                    Chip(text: w.label, selected: w.id == windowId) { windowId = w.id }
                }
            }
            let oi = s.oi[window]
            if let oi, !oi.rows.isEmpty {
                let near = oi.rows.filter { abs($0.strike - s.spot) <= 300 }.sorted { $0.strike > $1.strike }
                let maxOI = max(near.map { max($0.putOI, $0.callOI) }.max() ?? 1, 1)
                Text(oi.thenT.value.map { "Change since \(Fmt.clock($0)) (lakh)" } ?? "No earlier ladder for this window")
                    .font(.footnote).foregroundStyle(Ink.faint)
                VStack(spacing: 0) {
                    ForEach(near, id: \.strike) { r in
                        OiLine(r: r, maxOI: maxOI, floor: r.strike == s.walls.floor.value, ceiling: r.strike == s.walls.ceiling.value, atm: abs(r.strike - s.spot) < 25)
                    }
                }
            } else {
                Text("No OI ladder yet.").font(.footnote).foregroundStyle(Ink.faint)
            }
        }
    }
}

private struct WallChart: View {
    static let overhang: CGFloat = 6
    let rows: [WallHistoryRow]
    var body: some View {
        Canvas { ctx, size in
            // y range: bars, plus a wall within 60 pts of them (wallHistory.ts yDomain)
            var lo = rows.map(\.l).min()!, hi = rows.map(\.h).max()!
            let loB = lo, hiB = hi
            for r in rows {
                for w in [r.floor.value, r.ceiling.value].compactMap({ $0 }) {
                    if w < lo && loB - w <= 60 { lo = w }
                    if w > hi && w - hiB <= 60 { hi = w }
                }
            }
            lo -= 6; hi += 6
            func y(_ v: Double) -> CGFloat { size.height * CGFloat(1 - (v - lo) / (hi - lo)) }
            // markers at the first/last bar draw past the plot (Compose's Canvas does not clip; SwiftUI's does)
            let pad = WallChart.overhang
            let dx = (size.width - 2 * pad) / CGFloat(rows.count - 1)
            func steps(_ get: (WallHistoryRow) -> Double?, _ color: Color) {
                var path = Path()
                var prev: CGPoint?
                for (i, r) in rows.enumerated() {
                    guard let v = get(r), v >= lo, v <= hi else { prev = nil; continue }
                    let p = CGPoint(x: pad + CGFloat(i) * dx, y: y(v))
                    if let q = prev {
                        path.move(to: q); path.addLine(to: CGPoint(x: p.x, y: q.y)); path.addLine(to: p)
                    }
                    prev = p
                }
                ctx.stroke(path, with: .color(color), lineWidth: 1.5)
            }
            steps({ $0.floor.value }, Ink.up.opacity(0.7))
            steps({ $0.ceiling.value }, Ink.down.opacity(0.7))
            var close = Path()
            for (i, r) in rows.enumerated() {
                let p = CGPoint(x: pad + CGFloat(i) * dx, y: y(r.c))
                if i == 0 { close.move(to: p) } else { close.addLine(to: p) }
            }
            ctx.stroke(close, with: .color(Ink.done), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
            for (i, r) in rows.enumerated() {
                for e in r.events {
                    let at = CGPoint(x: pad + CGFloat(i) * dx, y: y(e.spot))
                    switch e.stage {
                    case .confirmed:
                        let allowed = r.verdicts?[e.side]?.allowed == true
                        if allowed {
                            ctx.fill(Path(ellipseIn: CGRect(x: at.x - 4.5, y: at.y - 4.5, width: 9, height: 9)), with: .color(Ink.go))
                        } else {
                            ctx.stroke(Path(ellipseIn: CGRect(x: at.x - 4, y: at.y - 4, width: 8, height: 8)), with: .color(Ink.muted), lineWidth: 1.5)
                        }
                    case .failed:
                        var x = Path()
                        x.move(to: CGPoint(x: at.x - 3.5, y: at.y - 3.5)); x.addLine(to: CGPoint(x: at.x + 3.5, y: at.y + 3.5))
                        x.move(to: CGPoint(x: at.x - 3.5, y: at.y + 3.5)); x.addLine(to: CGPoint(x: at.x + 3.5, y: at.y - 3.5))
                        ctx.stroke(x, with: .color(Ink.stop), lineWidth: 2)
                    default:
                        break
                    }
                }
            }
        }
    }
}

/// One strike: put OI (green, grows left) · strike · call OI (red, grows right), with the change in lakh.
private struct OiLine: View {
    let r: OiChangeRow
    let maxOI: Double
    let floor: Bool
    let ceiling: Bool
    let atm: Bool

    private func delta(_ now: Double, _ then: Double?) -> String {
        guard let then else { return "" }
        let d = ((now - then) / 1e4 + 0.5).rounded(.down) / 10
        return "\(d > 0 ? "+" : "")\(Fmt.num(d))"
    }

    var body: some View {
        HStack(spacing: 0) {
            Text(delta(r.putOI, r.putThen.value)).font(.numbers(10, .regular))
                .foregroundStyle((r.putThen.value ?? r.putOI) <= r.putOI ? Ink.up : Ink.warn)
                .frame(width: 40, alignment: .leading)
            bar(r.putOI, Ink.up.opacity(floor ? 0.95 : 0.45), alignment: .trailing)
            Text(Fmt.num(r.strike)).font(.numbers(11, floor || ceiling || atm ? .black : .medium))
                .foregroundStyle(floor ? Ink.up : ceiling ? Ink.down : atm ? Ink.text : Ink.muted)
                .lineLimit(1).minimumScaleFactor(0.8)
                .frame(width: 58)
            bar(r.callOI, Ink.down.opacity(ceiling ? 0.95 : 0.45), alignment: .leading)
            Text(delta(r.callOI, r.callThen.value)).font(.numbers(10, .regular))
                .foregroundStyle((r.callThen.value ?? r.callOI) <= r.callOI ? Ink.down : Ink.warn)
                .frame(width: 40, alignment: .trailing)
        }
        .frame(height: 20)
    }

    private func bar(_ v: Double, _ color: Color, alignment: Alignment) -> some View {
        GeometryReader { geo in
            RoundedRectangle(cornerRadius: 3).fill(color)
                .frame(width: geo.size.width * CGFloat(min(max(v / maxOI, 0), 1)), height: 12)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: alignment)
        }
    }
}
