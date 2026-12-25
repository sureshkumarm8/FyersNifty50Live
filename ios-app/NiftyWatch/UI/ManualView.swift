import SwiftUI
import NiftyEngine

/// The Android toneColor: the web's tone names → the palette.
func toneColor(_ tone: String) -> Color {
    switch tone {
    case "emerald": return Ink.go
    case "amber": return Ink.warn
    case "rose": return Ink.stop
    case "sky": return Ink.done
    case "violet": return Color(hex: 0xA78BFA)
    default: return Ink.wait
    }
}

/**
 * NATIVE MANUAL SCREEN — the web Manual tab on the phone, from the phone's own feed (no Mac needed):
 * decision · wall map · LONG/SHORT setups · on track? · plan the trade · trail/stop guard · journal
 * (port of Android ui/manual/ManualScreen.kt). Everything comes from the shared ManualEngine; this file only draws.
 */
struct ManualView: View {
    let openJournal: () -> Void
    @ObservedObject private var manual = ManualModel.shared

    var body: some View {
        let ui = manual.ui
        ScrollView {
            VStack(spacing: 14) {
                if ui.practice { Banner(text: "Practice: a replayed day. Tickets here are not journaled.", color: Ink.done) }
                if let s = ui.snapshot {
                    ManualDecisionCard(s: s)
                    WallMapCard(s: s)
                    SetupCard(d: s.long_.decision)
                    SetupCard(d: s.short_.decision)
                } else {
                    CardBox {
                        LabelText("MANUAL")
                        Text("Waiting for market data").font(.headline).foregroundStyle(Ink.text)
                        Text("The Manual read starts with the first OI ladder of the session (or a replay).").font(.footnote).foregroundStyle(Ink.faint)
                    }
                }
                if let t = ui.onTrack { OnTrackCard(t: t) }
                if let s = ui.snapshot { PlanTradeCard(ui: ui, s: s) }
                if ui.watched != nil || ui.lock?.locked == true { TrailCard(ui: ui) }
                Button(action: openJournal) {
                    Text("Journal · paste Kite's executed orders").font(.body.weight(.semibold)).foregroundStyle(Ink.text)
                        .frame(maxWidth: .infinity).frame(height: 52)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }.buttonStyle(.plain)
            }
            .padding(.horizontal, 16).padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
    }
}

private struct Levels: View {
    let p: SetupPlan
    var body: some View {
        HStack(spacing: 8) {
            ForEach([("ENTRY", p.entry, Ink.text), ("STOP", p.stop, Ink.stop), ("TARGET", p.target, Ink.go)], id: \.0) { label, v, c in
                VStack(alignment: .leading, spacing: 2) {
                    Text(label).font(.system(size: 10, weight: .bold)).tracking(1).foregroundStyle(Ink.muted)
                    Text(Fmt.inr(v)).font(.numbers(18, .bold)).foregroundStyle(c).lineLimit(1).minimumScaleFactor(0.7)
                }
                .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
        }
    }
}

private struct ManualDecisionCard: View {
    let s: ManualSnapshot
    var body: some View {
        let c = toneColor(s.word.tone)
        CardBox(border: c.opacity(0.55)) {
            LabelText("MANUAL · WHAT YOUR SYSTEM SEES")
            Text(s.word.word).font(.title2.weight(.black)).foregroundStyle(c)
            Text(s.word.line).font(.subheadline).foregroundStyle(Ink.text.opacity(0.9))
            if let p = s.word.plan { Levels(p: p) }
            Text("Nifty \(Fmt.inr(s.spot)) · floor \(s.walls.floor.value.map { Fmt.inr($0) } ?? "—") · ceiling \(s.walls.ceiling.value.map { Fmt.inr($0) } ?? "—") · as of \(Fmt.clock(s.now))")
                .font(.footnote).foregroundStyle(Ink.faint)
        }
    }
}

private func verdictColor(_ v: Verdict) -> Color {
    switch v.name {
    case "GO": return Ink.go
    case "READY": return Ink.done
    case "WATCH": return Ink.warn
    case "AVOID": return Ink.stop
    default: return Ink.faint
    }
}

private struct SetupCard: View {
    let d: SideDecision
    var body: some View {
        let vc = verdictColor(d.verdict)
        let long = d.side == .long_
        CardBox(border: d.verdict.name == "GO" ? Ink.go.opacity(0.6) : Ink.line) {
            HStack {
                LabelText(long ? "LONG · OFF THE FLOOR" : "SHORT · OFF THE CEILING")
                Spacer()
                Text(d.verdict.name).font(.label).tracking(1.2).foregroundStyle(vc)
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(vc.opacity(0.15), in: RoundedRectangle(cornerRadius: 8))
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(vc.opacity(0.6), lineWidth: 1))
            }
            Text(d.headline).font(.headline).foregroundStyle(Ink.text)
            Text(d.sub).font(.footnote).foregroundStyle(Ink.muted)
            SetupStepper(stage: d.stage, verdict: d.verdict)
            if let trig = d.trigger.value {
                let dist = d.distToTrigger.value.map { x in " · \(Int((abs(x)).rounded(.toNearestOrAwayFromZero))) pts \(x > 0 ? "to go" : "through")" } ?? ""
                Text("Trigger: a 1-min close \(long ? "above" : "below") \(Fmt.inr(trig))\(dist)").font(.numbers(13)).foregroundStyle(Ink.done)
            }
            if let p = d.plan { Levels(p: p) }
            ForEach(Array(d.checks.enumerated()), id: \.offset) { _, c in CheckLine(c: c) }
            ForEach(d.blockers, id: \.self) { Text("✕ \($0)").font(.footnote).foregroundStyle(Ink.stop) }
            ForEach(d.warnings, id: \.self) { Text("! \($0)").font(.footnote).foregroundStyle(Ink.warn) }
            Text(d.dayAligned ? "With the day ✓" : "Not with the day").font(.footnote).foregroundStyle(d.dayAligned ? Ink.go : Ink.faint)
        }
    }
}

private struct SetupStepper: View {
    let stage: Stage
    let verdict: Verdict
    private static let steps: [(Stage, String)] = [(.atWall, "At wall"), (.stalling, "Stalling"), (.turning, "Turning"), (.confirmed, "Confirmed")]
    var body: some View {
        let reached = (verdict.name == "GO" || (verdict.name == "AVOID" && stage == .idle)) ? 3 : (Self.steps.firstIndex { $0.0 == stage } ?? -1)
        HStack(spacing: 0) {
            ForEach(Array(Self.steps.enumerated()), id: \.offset) { i, step in
                let on = reached >= 0 && i <= reached
                VStack(spacing: 2) {
                    Circle().fill(on ? (i == 3 ? Ink.go : Ink.done) : Ink.line).frame(width: 12, height: 12)
                    Text(step.1).font(.system(size: 10)).foregroundStyle(on ? Ink.text : Ink.faint)
                }
                .frame(maxWidth: .infinity)
            }
        }
    }
}

private struct CheckLine: View {
    let c: DecisionCheck
    var body: some View {
        let ok = c.ok.value
        HStack(alignment: .top, spacing: 0) {
            Text(ok == true ? "✓" : ok == false ? "✕" : "·").fontWeight(.bold)
                .foregroundStyle(ok == true ? Ink.go : ok == false ? Ink.stop : Ink.faint)
                .frame(width: 18, alignment: .leading)
            VStack(alignment: .leading, spacing: 1) {
                Text(c.label).font(.footnote.weight(.semibold)).foregroundStyle(Ink.text)
                Text(c.detail).font(.system(size: 11)).foregroundStyle(Ink.faint)
            }
        }
    }
}

private struct OnTrackCard: View {
    let t: OnTrack
    var body: some View {
        let c = toneColor(t.tone)
        CardBox {
            LabelText("ON TRACK?")
            Text(t.verdict).font(.subheadline).foregroundStyle(c)
            if t.trades > 0 {
                HStack(spacing: 0) {
                    Text("Win rate \(t.winRate.value.map { Fmt.num($0) } ?? "?")%").font(.numbers(13)).foregroundStyle(Ink.text)
                        .frame(width: 110, alignment: .leading)
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Ink.line)
                            Rectangle().fill(c).frame(width: geo.size.width * CGFloat(min(max((t.winRate.value ?? 0) / 100, 0), 1)))
                            Rectangle().fill(Ink.text).frame(width: 2).offset(x: geo.size.width * 0.75 - 2)
                        }
                        .clipShape(Capsule())
                    }
                    .frame(height: 10)
                }
                Text("\(t.trades) trades · \(t.wins) wins · net ₹\(Fmt.inr(t.net))\(t.netComplete ? "" : " (some gross)") · rules kept \(t.rulesPct.value.map { Fmt.num($0) + "%" } ?? "?") · avg \(t.avgPts.value.map { Fmt.num($0) } ?? "?") pts")
                    .font(.footnote).foregroundStyle(Ink.muted)
                if !t.workOn.isEmpty { Text("Work on: \(t.workOn.joined(separator: " · "))").font(.footnote).foregroundStyle(Ink.warn) }
            }
        }
    }
}

/// The ticket that checks itself (checkTicket + entryGate through the shared engine), with a risk/reward bar.
private struct PlanTradeCard: View {
    let ui: ManualUi
    let s: ManualSnapshot
    @State private var long = false
    @State private var nrml = false
    @State private var entry = ""
    @State private var stop = ""
    @State private var target = ""
    @State private var premium = ""
    @State private var ppp = "0.5"
    @State private var qty = "65"
    @State private var reason = ""
    @State private var logged = false

    private var side: Side { long ? .long_ : .short_ }

    var body: some View {
        let input: TicketInput? = Self.num(entry).map { e in
            ManualBridge.shared.ticketInput(s: s, side: side, product: nrml ? .nrml : .mis, entry: e, stop: Self.num(stop).kotlin, target: Self.num(target).kotlin,
                                            qty: Int(qty.trimmingCharacters(in: .whitespaces)).map { KotlinInt(value: Int32(clamping: $0)) },
                                            premiumPerPoint: Self.num(ppp).kotlin, premium: Self.num(premium).kotlin, tradesToday: Int32(ui.tradesToday))
        }
        let check = input.flatMap { ManualBridge.shared.checkTicket(input: $0) }
        let gate = input.flatMap { ManualBridge.shared.entryGate(s: s, side: side, entry: $0.entry, stop: $0.stop, target: $0.target, dayTicks: ui.dayTicks) }
        let locked = ui.lock?.locked == true
        let canLog = input != nil && check?.ok == true && gate != nil && (gate?.needsReason != true || !reason.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) && !locked && !logged

        CardBox {
            LabelText("PLAN THE TRADE")
            HStack(spacing: 6) {
                Chip(text: "LONG", selected: long) { long = true; logged = false }
                Chip(text: "SHORT", selected: !long) { long = false; logged = false }
                Spacer().frame(width: 8)
                Chip(text: "MIS", selected: !nrml) { nrml = false }
                Chip(text: "NRML", selected: nrml) { nrml = true }
            }
            HStack(spacing: 8) {
                Field(label: "Entry", text: Binding(get: { entry }, set: { entry = $0; logged = false }))
                Field(label: "Stop", text: $stop)
                Field(label: "Target", text: $target)
            }
            HStack(spacing: 8) {
                Field(label: "Premium ₹", text: $premium)
                Field(label: "₹ per pt", text: $ppp)
                Field(label: "Qty", text: $qty, keyboard: .numberPad)
            }
            Chip(text: "Quick plan from the last 3 bars", selected: false) {
                if let q = ManualBridge.shared.quickPlan(s: s, side: side) {
                    entry = Fmt.num(q.entry); stop = Fmt.num(q.stop); target = Fmt.num(q.target); logged = false
                }
            }
            if let check {
                RiskBar(c: check)
                ForEach(Array(check.checks.enumerated()), id: \.offset) { _, c in
                    Text("\(c.severity == "BLOCK" ? "✕" : c.severity == "WARN" ? "!" : "✓") \(c.message)").font(.footnote)
                        .foregroundStyle(c.severity == "BLOCK" ? Ink.stop : c.severity == "WARN" ? Ink.warn : Ink.go)
                }
            } else {
                Text("Enter the Nifty entry level (or tap Quick plan).").font(.footnote).foregroundStyle(Ink.faint)
            }
            if let gate {
                ForEach(Array(gate.items.enumerated()), id: \.offset) { _, g in
                    Text("\(g.severity == "REASON" ? "⚠" : "!") \(g.message)").font(.footnote).foregroundStyle(g.severity == "REASON" ? Ink.stop : Ink.warn)
                }
                if gate.needsReason { Field(label: "Why take it anyway? (required)", text: $reason, keyboard: .default) }
            }
            Button {
                guard canLog, let input, let check, let gate else { return }
                let r = reason.trimmingCharacters(in: .whitespacesAndNewlines)
                ManualModel.shared.logTicket(input: input, check: check, gate: gate, reason: r.isEmpty ? nil : r, context: (long ? s.long_ : s.short_).context)
                logged = true
            } label: {
                Text(logged ? "Ticket logged ✓ · alarms watch your levels" : locked ? "Day closed" : "Log ticket")
                    .font(.body.weight(.bold)).foregroundStyle(canLog ? Ink.bg : Ink.text.opacity(0.4))
                    .frame(maxWidth: .infinity).frame(height: 50)
                    .background(canLog ? Ink.go : Ink.text.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.plain).disabled(!canLog)
            Text("Place the real order in Paytm Money yourself; this app only reads prices.").font(.system(size: 11)).foregroundStyle(Ink.faint)
        }
    }

    private static func num(_ s: String) -> Double? { Double(s.trimmingCharacters(in: .whitespaces)) }
}

private struct RiskBar: View {
    let c: TicketResult
    var body: some View {
        if let risk = c.risk.value {
            let reward = c.reward.value ?? 0
            GeometryReader { geo in
                let a = max(risk, 0.1), b = max(reward, 0.1)
                HStack(spacing: 0) {
                    Rectangle().fill(Ink.stop.opacity(0.7)).frame(width: geo.size.width * CGFloat(a / (a + b)))
                    Rectangle().fill(Ink.go.opacity(0.7))
                }
                .clipShape(Capsule())
            }
            .frame(height: 14)
            Text("risk \(Fmt.num(risk)) pts · reward \(Fmt.num(reward)) pts\(c.rr.value.map { " · R/R \(Fmt.num($0))" } ?? "")"
                 + (c.netIfTarget.value.map { " · ₹\(Fmt.inr($0)) if target" } ?? "") + (c.netIfStop.value.map { " · ₹\(Fmt.inr($0)) if stop" } ?? "")
                 + (c.breakEvenWinRate.value.map { " · break-even \(Fmt.num($0))% wins" } ?? ""))
                .font(.numbers(12, .regular)).foregroundStyle(Ink.muted)
        }
    }
}

/// An outlined field with its label (Android OutlinedTextField).
struct Field: View {
    let label: String
    @Binding var text: String
    var keyboard: UIKeyboardType = .decimalPad
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label).font(.system(size: 11)).foregroundStyle(Ink.muted).lineLimit(1).minimumScaleFactor(0.8)
            TextField("", text: $text, axis: keyboard == .default ? .vertical : .horizontal)
                .keyboardType(keyboard)
                .font(.numbers(15, .regular)).foregroundStyle(Ink.text)
                .padding(.horizontal, 10).padding(.vertical, 10)
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(Ink.line, lineWidth: 1))
        }
        .frame(maxWidth: .infinity)
    }
}

private struct TrailCard: View {
    let ui: ManualUi
    var body: some View {
        let g = ui.guardState
        let c: Color = {
            switch g?.state {
            case "STOP_HIT": return Ink.stop
            case "STOP_TOUCHED": return Ink.warn
            case "TIME_CHECK": return Ink.done
            default: return Ink.go
            }
        }()
        CardBox(border: c.opacity(0.5)) {
            LabelText("YOUR TRADE · STOP GUARD")
            if let w = ui.watched {
                Text("\(w.side.name) · entry \(w.entry.value.map { Fmt.inr($0) } ?? "?") · stop \(w.stop.value.map { Fmt.inr($0) } ?? "?") · target \(w.target.value.map { Fmt.inr($0) } ?? "?")")
                    .font(.numbers(14)).foregroundStyle(Ink.text)
            }
            if let g, !g.message.isEmpty {
                Text(g.message).font(.subheadline).foregroundStyle(c)
            } else if ui.watched != nil {
                Text("Levels are being watched; the alarm rings at the stop, the target and the time exit.").font(.footnote).foregroundStyle(Ink.muted)
            }
            if let lock = ui.lock, lock.locked { Text(lock.reason).font(.subheadline).foregroundStyle(Ink.stop) }
        }
    }
}
