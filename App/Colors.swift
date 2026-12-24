import SongsheetCore
import AppKit
import SwiftUI

extension NSColor {
    static func pair(_ light: Int, _ dark: Int, _ name: String) -> NSColor {
        func color(_ hex: Int) -> NSColor {
            NSColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
        }
        return NSColor(name: name) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? color(dark) : color(light) }
    }
    static let page = pair(0xFFFFFF, 0x1C1C1F, "page")
    static let lit = pair(0xFFD65C, 0x7A5A0C, "lit")
    static let problem = pair(0xC62F35, 0xFF8A8D, "problem")
}

extension Ink {
    var color: NSColor { Self.colors[self]! }
    private static let colors: [Ink: NSColor] = [
        .word: .pair(0x1B66B3, 0x6FB7FF, "word"), .drum: .pair(0xA94E14, 0xF3A066, "drum"), .note: .pair(0x1B7350, 0x72D3A4, "note"),
        .chord: .pair(0x7346C4, 0xBDA2F8, "chord"), .section: .pair(0xB3302A, 0xFF9189, "section"), .rest: .pair(0x85858C, 0x85858C, "rest"),
        .comment: .pair(0x6F6F77, 0x9A9AA2, "comment"),
    ]
}

enum PartColor {
    private static let all = [0x4C9BE8, 0xE2725B, 0x57B894, 0xA97BE0, 0xE0A63C, 0xD9669B, 0x5BB7C5, 0x8FAE4A, 0xC98B5E]
    static func of(_ part: Int) -> Color {
        let hex = all[part % all.count]
        return Color(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }
}
