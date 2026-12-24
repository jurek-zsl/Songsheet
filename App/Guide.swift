import SongsheetCore
import SwiftUI

/// The language guide, shown from the same Markdown that is in docs/NOCTAVE.md. It knows the few forms that file uses.
struct GuideView: View {
    private enum Block {
        case heading(Int, String), words(String), item(String), code(String), table([[String]])
    }
    private let blocks: [Block]
    @State private var chosen: Int?

    init() { blocks = Self.read(Shipped.guide()) }

    var body: some View {
        NavigationSplitView {
            List(selection: $chosen) {
                ForEach(Array(blocks.enumerated()), id: \.offset) { n, block in
                    if case .heading(2, let title) = block { Text(title).tag(n) }
                }
            }
            .navigationSplitViewColumnWidth(min: 170, ideal: 210)
        } detail: {
            ScrollViewReader { page in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 10) {
                        ForEach(Array(blocks.enumerated()), id: \.offset) { n, block in show(block).id(n) }
                    }
                    .padding(28).frame(maxWidth: 720, alignment: .leading).frame(maxWidth: .infinity)
                    .textSelection(.enabled)
                }
                .background(Color(nsColor: .page))
                .onChange(of: chosen) { if let chosen { withAnimation { page.scrollTo(chosen, anchor: .top) } } }
            }
        }
    }

    @ViewBuilder private func show(_ block: Block) -> some View {
        switch block {
        case .heading(let level, let text):
            Text(text).font(level == 1 ? .largeTitle.bold() : level == 2 ? .title2.bold() : .headline).padding(.top, level == 2 ? 18 : 6).accessibilityAddTraits(.isHeader)
        case .words(let text): inline(text)
        case .item(let text): HStack(alignment: .firstTextBaseline, spacing: 8) { Text("•").foregroundStyle(.secondary); inline(text) }
        case .code(let text): Text(Self.paint(text)).font(.system(size: 12.5, design: .monospaced)).lineSpacing(3).padding(12).frame(maxWidth: .infinity, alignment: .leading).background(.quaternary.opacity(0.5), in: .rect(cornerRadius: 8))
        case .table(let rows):
            Grid(alignment: .topLeading, horizontalSpacing: 18, verticalSpacing: 7) {
                ForEach(Array(rows.enumerated()), id: \.offset) { n, row in
                    GridRow { ForEach(Array(row.enumerated()), id: \.offset) { _, cell in inline(cell).fontWeight(n == 0 ? .semibold : .regular) } }
                    if n == 0 { Divider() }
                }
            }
        }
    }
    private func inline(_ text: String) -> Text {
        var out = (try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(text)
        for run in out.runs where run.inlinePresentationIntent?.contains(.code) == true { out[run.range].foregroundColor = Color(nsColor: Ink.word.color) }
        return Text(out)
    }
    /// Examples have the colours of the editor.
    private static func paint(_ text: String) -> AttributedString {
        let out = NSMutableAttributedString(string: text)
        for mark in (try? Reader.shared.marks(text)) ?? [] where mark.range.upperBound <= out.length { out.addAttribute(.foregroundColor, value: mark.ink.color, range: mark.range) }
        return (try? AttributedString(out, including: \.appKit)) ?? AttributedString(text)
    }

    private static func read(_ text: String) -> [Block] {
        var blocks: [Block] = [], code: [String]?, words: [String] = [], table: [[String]] = [], item = false
        func close() {
            if !words.isEmpty { blocks.append(item ? .item(words.joined(separator: " ")) : .words(words.joined(separator: " "))) }
            if !table.isEmpty { blocks.append(.table(table)) }
            (words, table, item) = ([], [], false)
        }
        for line in text.components(separatedBy: "\n") {
            if line.hasPrefix("```") {
                close()
                if let done = code { blocks.append(.code(done.joined(separator: "\n"))); code = nil } else { code = [] }
            } else if code != nil { code!.append(line) } else if let hit = line.firstMatch(of: /^(#+) (.*)/) {
                close()
                blocks.append(.heading(hit.1.count, String(hit.2)))
            } else if line.hasPrefix("|") {
                if !words.isEmpty { close() }
                if line.contains(/^\|[\s:|-]+$/) { continue }
                let cells = line.replacing("\\|", with: "\u{1}").split(separator: "|", omittingEmptySubsequences: false).dropFirst().dropLast()
                table.append(cells.map { $0.trimmingCharacters(in: .whitespaces).replacing("\u{1}", with: "|") })
            } else if line.hasPrefix("- ") {
                close()
                (item, words) = (true, [String(line.dropFirst(2))])
            } else if line.trimmingCharacters(in: .whitespaces).isEmpty { close() } else { words.append(line.trimmingCharacters(in: .whitespaces)) }
        }
        close()
        return blocks
    }
}
