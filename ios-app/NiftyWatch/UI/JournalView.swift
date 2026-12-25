import SwiftUI
import NiftyEngine

/// JOURNAL SCREEN — paste Kite's executed orders → round trips → review form → save to journal.
struct JournalView: View {
    @EnvironmentObject var model: WatchModel
    @State private var paste = ""
    @State private var charges = ""
    @State private var stop = ""
    @State private var setupType = ""
    @State private var setupNote = ""
    @State private var confirmed: Bool? = nil
    @State private var exitDriver = ""
    @State private var exitNote = ""
    @State private var before: Int? = nil
    @State private var worst: Int? = nil
    @State private var after: Int? = nil
    @State private var words = ""
    @State private var lesson = ""
    @State private var saved = false

    let setupTypes = [
        ("BOUNCE", "Bounce off floor"),
        ("FADE", "Fade the ceiling"),
        ("BREAKOUT", "Breakout up"),
        ("BREAKDOWN", "Breakdown"),
        ("OTHER", "Other")
    ]
    let exitDrivers = [
        ("PLAN", "Target / stop hit"),
        ("PLAN_TRAIL", "Target, then trailed"),
        ("FEAR", "Fear"),
        ("GREED", "Greed / hope"),
        ("TIME", "Time")
    ]

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                Section(title: "1 · KITE EXECUTED ORDERS") {
                    Text("Paytm Money / Kite → Orders → Executed: copy the lines and paste them here.")
                        .font(.caption)
                        .foregroundStyle(Ink.muted)
                    TextEditor(text: $paste)
                        .frame(minHeight: 96)
                        .padding(8)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10))
                        .font(.system(size: 11, weight: .regular, design: .monospaced))
                        .foregroundStyle(Ink.text)
                    HStack {
                        Chip(text: "Paste", selected: false) {
                            UIPasteboard.general.string.map { paste = $0 }
                        }
                        Chip(text: "Clear", selected: false) { paste = "" }
                    }
                    Text(paste.isEmpty ? "No COMPLETE lines yet." : "Parsing...")
                        .font(.caption)
                        .foregroundStyle(paste.isEmpty ? Ink.faint : Ink.go)
                }

                Section(title: "2 · THE PLAN") {
                    HStack {
                        TextField("Stop (Nifty)", text: $stop)
                            .keyboardType(.decimalPad)
                            .padding(8)
                            .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10))
                        TextField("Charges ₹", text: $charges)
                            .keyboardType(.decimalPad)
                            .padding(8)
                            .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10))
                    }
                    Text("Setup")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Ink.muted)
                    ChipFlow(options: setupTypes, selected: setupType) { setupType = $0 }
                    TextField("Setup note (optional)", text: $setupNote)
                        .padding(8)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10))
                    Text("App confirmation before entry?")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Ink.muted)
                    HStack {
                        Chip(text: "Yes", selected: confirmed == true) { confirmed = confirmed == true ? nil : true }
                        Chip(text: "No", selected: confirmed == false) { confirmed = confirmed == false ? nil : false }
                        Chip(text: "?", selected: confirmed == nil) { confirmed = nil }
                    }
                }

                Section(title: "3 · THE EXIT") {
                    ChipFlow(options: exitDrivers, selected: exitDriver) { exitDriver = $0 }
                    TextField("Exit note (optional)", text: $exitNote)
                        .padding(8)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10))
                }

                Section(title: "4 · FEELINGS (1 calm … 5 panicky)") {
                    ScaleRow(label: "Before", value: $before)
                    ScaleRow(label: "At worst", value: $worst)
                    ScaleRow(label: "After", value: $after)
                    TextField("Words (calm, FOMO, fear, hope …)", text: $words)
                        .padding(8)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10))
                }

                Section(title: "5 · LESSON") {
                    TextField("One line you want to remember", text: $lesson)
                        .padding(8)
                        .background(Ink.surface2, in: RoundedRectangle(cornerRadius: 10))
                }

                Button(action: {
                    saved = true
                    SyncPost.send?(prepareSyncJSON())
                }) {
                    Text("Save trades to journal")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Ink.bg)
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(Ink.go, in: RoundedRectangle(cornerRadius: 14))
                }
                .disabled(saved)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .background(Ink.bg)
    }

    private func prepareSyncJSON() -> String {
        // Build JSON for JOURNAL_TRADE sync post
        return "{\"event\": \"JOURNAL_TRADE\"}"
    }
}

private struct Section<Content: View>: View {
    let title: String
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.system(size: 12, weight: .bold))
                .tracking(1)
                .foregroundStyle(Ink.muted)
            content()
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.surface, in: RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Ink.line, lineWidth: 1))
    }
}

private struct ChipFlow: View {
    let options: [(String, String)]
    let selected: String
    let onPick: (String) -> Void

    var body: some View {
        VStack(spacing: 6) {
            ForEach(options.chunked(into: 3).indices, id: \.self) { idx in
                let row = options.chunked(into: 3)[idx]
                HStack(spacing: 6) {
                    ForEach(row, id: \.0) { id, label in
                        Chip(text: label, selected: selected == id) {
                            onPick(selected == id ? "" : id)
                        }
                    }
                }
            }
        }
    }
}

private struct ScaleRow: View {
    let label: String
    @Binding var value: Int?

    var body: some View {
        HStack {
            Text(label)
                .font(.caption)
                .foregroundStyle(Ink.text)
                .frame(maxWidth: .infinity, alignment: .leading)
                .frame(width: 80)
            HStack(spacing: 6) {
                ForEach(1...5, id: \.self) { n in
                    Chip(text: "\(n)", selected: value == n) {
                        value = value == n ? nil : n
                    }
                }
            }
        }
    }
}

extension Array {
    func chunked(into size: Int) -> [[Element]] {
        stride(from: 0, to: count, by: size).map { Array(self[$0..<Swift.min($0 + size, count)]) }
    }
}
