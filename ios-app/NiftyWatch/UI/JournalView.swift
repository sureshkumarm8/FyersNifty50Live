import SwiftUI
import UIKit
import NiftyEngine

/// services/manualJournal.ts SETUP_TYPES / EXIT_DRIVERS (ids and labels exactly, as Android JournalScreen.kt).
let SETUP_TYPES: [(String, String)] = [("BOUNCE", "Bounce off floor"), ("FADE", "Fade the ceiling"), ("BREAKOUT", "Breakout up"), ("BREAKDOWN", "Breakdown"), ("OTHER", "Other")]
let EXIT_DRIVERS: [(String, String)] = [("PLAN", "Target / stop hit"), ("PLAN + trail", "Target, then trailed"), ("FEAR", "Fear"), ("GREED", "Greed / hope"), ("TIME", "Time")]

/**
 * JOURNAL — the web Manual tab's journal form (port of Android ui/manual/JournalScreen.kt): paste Kite's
 * "Executed orders" → round trips with the best/worst Nifty move from the phone's own ticks → one review
 * form → the scalping-journal row(s) → Save (TRADE rows in the phone's journal + JOURNAL_TRADE to the Mac).
 * Parsing, pairing, excursion, rules and the row all come from the shared ManualEngine.
 */
struct JournalView: View {
    @EnvironmentObject private var model: WatchModel
    @ObservedObject private var manual = ManualModel.shared
    var overrideDay: String? = nil
    var overrideStop: Double? = nil

    var body: some View {
        let todayDay = manual.ui.day.isEmpty ? Fmt.date(model.ui.now) : manual.ui.day
        let day = overrideDay ?? todayDay
        let dayTicks = (day == manual.ui.day && !manual.ui.dayTicks.isEmpty) ? manual.ui.dayTicks : TickStore.shared.read(day: day)
        let defaultStop = overrideStop ?? manual.ui.watched?.stop.value
        let draft = ManualModel.shared.journalDraft(day: day)
        // Android: remember(day, ui.firstGo, ui.decision?.ticket) — a new GO / ticket or override re-reads the draft
        let draftKey = "\(day)|\(overrideStop.map { String($0) } ?? "-")|\(model.ui.firstGo.map { String($0.barAt) } ?? "-")|\(model.watcher.ticket.map { String($0.loggedAt) } ?? "-")"
        JournalForm(day: day, dayTicks: dayTicks, defaultStop: defaultStop, draft: draft)
            .id(draftKey)
    }
}

private struct JournalForm: View {
    let day: String
    let dayTicks: [Tick]
    let defaultStop: Double?
    let draft: JournalDraft?

    @State private var paste = ""
    @State private var charges = ""
    @State private var stop: String
    @State private var setupType: String
    @State private var setupNote: String
    @State private var confirmed: Bool?
    @State private var exitDriver: String
    @State private var exitNote: String
    @State private var before: Int?
    @State private var worst: Int?
    @State private var after: Int?
    @State private var words = ""
    @State private var lesson = ""
    @State private var saved = false

    init(day: String, dayTicks: [Tick], defaultStop: Double?, draft: JournalDraft?) {
        self.day = day; self.dayTicks = dayTicks; self.defaultStop = defaultStop; self.draft = draft
        _stop = State(initialValue: (draft?.stop.value ?? defaultStop).map { Fmt.num($0) } ?? "")
        _setupType = State(initialValue: draft?.setupType ?? "")
        _setupNote = State(initialValue: draft?.setupNote ?? "")
        _confirmed = State(initialValue: draft.map { $0.confirmed })
        _exitDriver = State(initialValue: draft?.exitDriver ?? "")
        _exitNote = State(initialValue: draft?.exitNote ?? "")
    }

    private struct Built {
        let trip: RoundTrip
        let ex: Excursion
        let rules: [RuleCheck]
        let row: String
    }

    var body: some View {
        let trips = journalTrips(paste)
        let feel = Feelings(before: before.map { KotlinInt(value: Int32($0)) }, worst: worst.map { KotlinInt(value: Int32($0)) },
                            after: after.map { KotlinInt(value: Int32($0)) }, words: words)
        let setupLabel = SETUP_TYPES.first { $0.0 == setupType }?.1 ?? ""
        let setupText = [setupLabel, setupNote.trimmed].filter { !$0.isEmpty }.joined(separator: ": ")
        let exitText = exitDriver.isEmpty ? "" : "\(exitDriver)\(exitNote.trimmed.isEmpty ? "" : ": \(exitNote.trimmed)")"
        let stopD = Double(stop.trimmed), chargesD = Double(charges.trimmed)
        let built: [Built] = trips.enumerated().map { i, t in
            let ex = ManualEngine.shared.measureExcursion(trip: t, day: day, ticks: dayTicks)
            let rules = ManualEngine.shared.scoreRules(trip: t, tradeNo: Int32(i + 1), stop: stopD.kotlin, spotIn: ex.spotIn, confirmed: confirmed.map { KotlinBoolean(value: $0) })
            let row = ManualEngine.shared.journalRow(day: day, n: Int32(i + 1), trip: t, ex: ex,
                                                     opts: JournalOpts(charges: chargesD.kotlin, setup: setupText, stop: stopD.kotlin, exitDriver: exitText,
                                                                       rulesKept: ManualEngine.shared.rulesText(rules: rules), lesson: lesson.trimmed, feelings: feel))
            return Built(trip: t, ex: ex, rules: rules, row: row)
        }
        let missing = ManualEngine.shared.missingFields(d: MissingInput(stop: stopD.kotlin, setupType: setupType, exitDriver: exitDriver,
                                                                        before: before.map { KotlinInt(value: Int32($0)) }, worst: worst.map { KotlinInt(value: Int32($0)) },
                                                                        after: after.map { KotlinInt(value: Int32($0)) }, lesson: lesson, charges: chargesD.kotlin))

        ScrollView {
            VStack(spacing: 12) {
                if let draft {
                    Banner(text: "Draft pre-filled from today's GO (\(draft.setupNote)). Paste your Kite fills and add feelings + lesson.", color: Ink.done)
                }
                Section(title: "1 · KITE EXECUTED ORDERS") {
                    Text("Paytm Money / Kite → Orders → Executed: copy the lines and paste them here.").font(.footnote).foregroundStyle(Ink.muted)
                    ZStack(alignment: .topLeading) {
                        if paste.isEmpty {
                            Text("09:42:07  SELL  NIFTY … CE NFO  MIS  65 / 65  236.15  COMPLETE").font(.system(size: 11, design: .monospaced)).foregroundStyle(Ink.faint)
                                .padding(.horizontal, 14).padding(.vertical, 18).allowsHitTesting(false)
                        }
                        TextEditor(text: Binding(get: { paste }, set: { paste = $0; saved = false }))
                            .font(.system(size: 11, design: .monospaced)).foregroundStyle(Ink.text)
                            .scrollContentBackground(.hidden)
                            .autocorrectionDisabled().textInputAutocapitalization(.never)
                            .padding(8)
                    }
                    .frame(minHeight: 96)
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(Ink.line, lineWidth: 1))
                    HStack(spacing: 8) {
                        Chip(text: "Paste", selected: false) { if let s = UIPasteboard.general.string { paste = s; saved = false } }
                        Chip(text: "Clear", selected: false) { paste = ""; saved = false }
                    }
                    Text(trips.isEmpty ? "No COMPLETE lines yet." : "\(trips.count) round trip(s) found.").font(.footnote).foregroundStyle(trips.isEmpty ? Ink.faint : Ink.go)
                    ForEach(Array(built.enumerated()), id: \.offset) { _, b in TripRow(t: b.trip, ex: b.ex) }
                }
                Section(title: "2 · THE PLAN") {
                    HStack(spacing: 8) {
                        Field(label: "Stop (Nifty)", text: $stop)
                        Field(label: "Charges ₹", text: $charges)
                    }
                    if let b = built.first {
                        let p = ManualEngine.shared.stopProblem(view: b.trip.view, spotIn: b.ex.spotIn, stop: stopD.kotlin)
                        if !p.isEmpty { Text(p).font(.footnote).foregroundStyle(Ink.warn) }
                    }
                    LabelText("Setup")
                    ChipFlow(options: SETUP_TYPES, selected: setupType) { setupType = $0 }
                    TextBox(label: "Setup note (optional)", text: $setupNote)
                    LabelText("App confirmation before entry?")
                    HStack(spacing: 6) {
                        Chip(text: "Yes", selected: confirmed == true) { confirmed = true }
                        Chip(text: "No", selected: confirmed == false) { confirmed = false }
                        Chip(text: "?", selected: confirmed == nil) { confirmed = nil }
                    }
                }
                Section(title: "3 · THE EXIT") {
                    ChipFlow(options: EXIT_DRIVERS, selected: exitDriver) { exitDriver = $0 }
                    TextBox(label: "Exit note (optional)", text: $exitNote)
                }
                Section(title: "4 · FEELINGS (1 calm … 5 panicky)") {
                    Scale(label: "Before", value: $before)
                    Scale(label: "At worst", value: $worst)
                    Scale(label: "After", value: $after)
                    TextBox(label: "Words (calm, FOMO, fear, hope …)", text: $words)
                }
                Section(title: "5 · LESSON") { TextBox(label: "One line you want to remember", text: $lesson) }
                if !built.isEmpty {
                    Section(title: "RULES · PREVIEW") {
                        ForEach(Array(built.enumerated()), id: \.offset) { i, b in
                            Text("Trade \(i + 1): \(ManualEngine.shared.rulesText(rules: b.rules))").font(.footnote).foregroundStyle(Ink.text)
                            ScrollView(.horizontal, showsIndicators: false) {
                                Text(b.row).font(.system(size: 10, design: .monospaced)).foregroundStyle(Ink.muted).lineLimit(1).fixedSize()
                            }
                        }
                        if !missing.isEmpty { Text("Still blank: \(missing.joined(separator: ", "))").font(.footnote).foregroundStyle(Ink.warn) }
                    }
                }
                let canSave = !built.isEmpty && !saved
                Button {
                    guard canSave else { return }
                    let trimmedNote = exitNote.trimmed, trimmedLesson = lesson.trimmed
                    ManualModel.shared.saveJournal(day: day, trades: built.map { b in
                        JournalSave(trip: b.trip, ex: b.ex, charges: chargesD, stop: stopD, feelings: feel,
                                    setupType: setupType.isEmpty ? nil : setupType, setup: setupText.isEmpty ? nil : setupText, confirmed: confirmed,
                                    exitDriver: exitDriver.isEmpty ? nil : exitDriver, exitNote: trimmedNote.isEmpty ? nil : trimmedNote,
                                    rules: b.rules, lesson: trimmedLesson.isEmpty ? nil : trimmedLesson, row: b.row)
                    })
                    saved = true
                } label: {
                    Text(saved ? "Saved ✓ (and sent to the Mac when sync is on)" : "Save \(built.count) trade(s) to the journal")
                        .font(.body.weight(.bold)).foregroundStyle(canSave ? Ink.bg : Ink.text.opacity(0.4))
                        .frame(maxWidth: .infinity).frame(height: 52)
                        .background(canSave ? Ink.go : Ink.text.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.plain).disabled(!canSave)
            }
            .padding(.horizontal, 16).padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
    }

}

/// The pasted Kite text → round trips (Android: pairRoundTrips(parseExecutedOrders(paste))).
func journalTrips(_ paste: String) -> [RoundTrip] {
    if paste.trimmed.isEmpty { return [] }
    return ManualBridge.shared.journalTrips(text: paste)
}

private struct TripRow: View {
    let t: RoundTrip
    let ex: Excursion
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top) {
                Text("\(t.view?.name ?? "?") · \(t.strike.value.map { Fmt.num($0) } ?? "") \(t.optionType ?? "") · \(t.entryTime)→\(t.exitTime)")
                    .font(.numbers(13, .regular)).foregroundStyle(Ink.text)
                Spacer(minLength: 6)
                Text("\(t.gross >= 0 ? "+" : "")₹\(Fmt.inr(t.gross))").font(.numbers(13, .bold)).foregroundStyle(t.gross >= 0 ? Ink.go : Ink.stop)
            }
            Text("Nifty \(ex.spotIn.value.map { Fmt.inr($0) } ?? "?") → \(ex.spotOut.value.map { Fmt.inr($0) } ?? "?") · best \(ex.mfe.value.map { Fmt.num($0) } ?? "?") / worst \(ex.mae.value.map { Fmt.num($0) } ?? "?") pts · \(t.qty) qty \(t.product)")
                .font(.footnote).foregroundStyle(Ink.muted)
        }
        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

private struct Section<Content: View>: View {
    let title: String
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            LabelText(title)
            content()
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Ink.line, lineWidth: 1))
    }
}

/// Option chips in rows of 3; tapping the selected one clears it.
private struct ChipFlow: View {
    let options: [(String, String)]
    let selected: String
    let pick: (String) -> Void
    var body: some View {
        let rows = stride(from: 0, to: options.count, by: 3).map { Array(options[$0..<min($0 + 3, options.count)]) }
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 6) {
                    ForEach(row, id: \.0) { id, label in Chip(text: label, selected: id == selected) { pick(id == selected ? "" : id) } }
                }
            }
        }
    }
}

private struct Scale: View {
    let label: String
    @Binding var value: Int?
    var body: some View {
        HStack(spacing: 6) {
            Text(label).font(.footnote).foregroundStyle(Ink.text).frame(width: 70, alignment: .leading)
            ForEach(1...5, id: \.self) { n in Chip(text: "\(n)", selected: value == n) { value = value == n ? nil : n } }
        }
    }
}

private struct TextBox: View {
    let label: String
    @Binding var text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label).font(.system(size: 11)).foregroundStyle(Ink.muted)
            TextField("", text: $text, axis: .vertical)
                .font(.subheadline).foregroundStyle(Ink.text)
                .padding(.horizontal, 10).padding(.vertical, 10)
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(Ink.line, lineWidth: 1))
        }
    }
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
