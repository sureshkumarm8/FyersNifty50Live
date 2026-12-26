import SwiftUI
import NiftyEngine

/// The Android app's palette (ui/theme/Theme.kt), so both phones look like one product.
enum Ink {
    static let bg = Color(hex: 0x0A0E14)
    static let surface = Color(hex: 0x111821)
    static let surface2 = Color(hex: 0x18212D)
    static let line = Color(hex: 0x243041)
    static let text = Color(hex: 0xE7EDF5)
    static let muted = Color(hex: 0x8A97A8)
    static let faint = Color(hex: 0x5B6778)

    static let go = Color(hex: 0x10B981)
    static let wait = Color(hex: 0x7C8BA1)
    static let warn = Color(hex: 0xF59E0B)
    static let stop = Color(hex: 0xF43F5E)
    static let done = Color(hex: 0x38BDF8)
    static let off = Color(hex: 0x5B6778)
    static let up = Color(hex: 0x22C55E)
    static let down = Color(hex: 0xEF4444)
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }
}

extension Tone {
    var color: Color {
        switch name {
        case "GO": return Ink.go
        case "WAIT": return Ink.wait
        case "WARN": return Ink.warn
        case "STOP": return Ink.stop
        case "DONE": return Ink.done
        default: return Ink.off
        }
    }
}

/// Text styles shared by every screen.
extension Font {
    static let label = Font.system(size: 11, weight: .bold).width(.standard)
    static func numbers(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font { .system(size: size, weight: weight).monospacedDigit() }
}

struct LabelText: View {
    let text: String
    var color: Color = Ink.muted
    init(_ text: String, color: Color = Ink.muted) { self.text = text; self.color = color }
    var body: some View { Text(text).font(.label).tracking(1.2).foregroundStyle(color) }
}

/// The rounded card every screen is built from.
struct CardBox<Content: View>: View {
    var border: Color = Ink.line
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) { content() }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(border, lineWidth: 1))
    }
}

struct Chip: View {
    let text: String
    let selected: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(text).font(.system(size: 14, weight: .semibold))
                .foregroundStyle(selected ? Ink.bg : Ink.text)
                .padding(.horizontal, 12).padding(.vertical, 8)
                .background(selected ? Ink.done : Ink.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        }.buttonStyle(.plain)
    }
}

struct Banner: View {
    let text: String
    let color: Color
    var body: some View {
        Text(text).font(.footnote).foregroundStyle(color)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(10)
            .background(color.opacity(0.12), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
