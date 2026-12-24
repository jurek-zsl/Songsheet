import SongsheetCore
import AppKit
import SwiftUI

/// The page a song is written on. Colours, problems and the lights are drawn over the text and are never part of it.
final class SongTextView: NSTextView, NSTextStorageDelegate, NSTextViewDelegate {
    weak var model: SongModel?
    private var problems: [Report.Problem] = []
    private var lit: [NSRange] = []
    private var fontSize = 0.0

    static func make() -> SongTextView {
        // the older layout system, because the newer one cannot colour text without changing it reliably
        let storage = NSTextStorage(), layout = NSLayoutManager(), container = NSTextContainer(size: NSSize(width: 0, height: CGFloat.greatestFiniteMagnitude))
        storage.addLayoutManager(layout)
        layout.addTextContainer(container)
        container.widthTracksTextView = true
        let view = SongTextView(frame: .zero, textContainer: container)
        view.delegate = view
        storage.delegate = view
        view.isRichText = false
        view.allowsUndo = true
        view.usesFindBar = true
        view.isIncrementalSearchingEnabled = true
        view.isVerticallyResizable = true
        view.maxSize = NSSize(width: CGFloat.greatestFiniteMagnitude, height: CGFloat.greatestFiniteMagnitude)
        view.autoresizingMask = .width
        view.textContainerInset = NSSize(width: 14, height: 14)
        view.backgroundColor = .page
        // a song is not prose: two dashes stay two dashes
        view.isAutomaticQuoteSubstitutionEnabled = false
        view.isAutomaticDashSubstitutionEnabled = false
        view.isAutomaticTextReplacementEnabled = false
        view.isAutomaticSpellingCorrectionEnabled = false
        view.isContinuousSpellCheckingEnabled = false
        view.isGrammarCheckingEnabled = false
        view.isAutomaticLinkDetectionEnabled = false
        view.isAutomaticDataDetectionEnabled = false
        view.isAutomaticTextCompletionEnabled = false
        view.inlinePredictionType = .no
        view.setAccessibilityLabel("Song")
        view.use(size: Look.shared.size)
        return view
    }

    func use(size: Double) {
        guard size != fontSize else { return }
        fontSize = size
        let font = NSFont.monospacedSystemFont(ofSize: size, weight: .regular), style = NSMutableParagraphStyle()
        // long lines go on a little to the right, so it is clear where a line begins
        style.headIndent = font.maximumAdvancement.width * 4
        style.lineHeightMultiple = 1.25
        self.font = font
        defaultParagraphStyle = style
        typingAttributes = [.font: font, .paragraphStyle: style, .foregroundColor: NSColor.textColor]
        textStorage?.setAttributes(typingAttributes, range: NSRange(location: 0, length: textStorage?.length ?? 0))
    }

    override var string: String {
        didSet { textStorage?.setAttributes(typingAttributes, range: NSRange(location: 0, length: textStorage?.length ?? 0)) }
    }

    // MARK: changes

    func textStorage(_ storage: NSTextStorage, didProcessEditing mask: NSTextStorageEditActions, range: NSRange, changeInLength delta: Int) {
        guard mask.contains(.editedCharacters) else { return }
        changed = (range.location, range.length - delta, range.length)
        // the text can only be read again when this change is complete
        DispatchQueue.main.async { [weak self] in self?.tell() }
        pending.append(changed!)
    }
    private var changed: (Int, Int, Int)?
    private var pending: [(Int, Int, Int)] = []
    private func tell() {
        let all = pending
        pending = []
        for (at, old, new) in all { model?.textChanged(at: at, old: old, new: new) }
    }

    override func didChangeText() {
        super.didChangeText()
        tell()
        needsDisplay = true
    }

    /// A button or a knob changes the text. The cursor may be in another part, and the panel must not go there.
    private var isChanging = false

    /// One change that can be undone. The music follows.
    func change(_ change: TextChange, undoName: String) -> Bool {
        guard change.range.upperBound <= textStorage!.length, shouldChangeText(in: change.range, replacementString: change.text) else { return false }
        let selected = selectedRange()
        isChanging = true
        defer { isChanging = false }
        breakUndoCoalescing()
        textStorage!.replaceCharacters(in: change.range, with: NSAttributedString(string: change.text, attributes: typingAttributes))
        didChangeText()
        undoManager?.setActionName(undoName)
        breakUndoCoalescing()
        let grown = (change.text as NSString).length - change.range.length
        if selected.location >= change.range.upperBound { setSelectedRange(NSRange(location: selected.location + grown, length: selected.length)) }
        return true
    }

    /// Writes a step at the cursor, with a space between it and what stands before and after.
    func write(step: String) {
        let at = selectedRange(), text = string as NSString
        let before = at.location > 0 ? text.substring(with: NSRange(location: at.location - 1, length: 1)) : "\n"
        let after = at.upperBound < text.length ? text.substring(with: NSRange(location: at.upperBound, length: 1)) : "\n"
        let new = (" \n\t[".contains(before) ? "" : " ") + step + (" \n\r]".contains(after) ? "" : " ")
        if change(TextChange(range: at, text: new), undoName: "Write Notes") {
            setSelectedRange(NSRange(location: at.location + (new as NSString).length, length: 0))
            scrollRangeToVisible(selectedRange())
        }
    }

    @objc func toggleComment(_ sender: Any?) {
        let all = string as NSString, lines = all.lineRange(for: selectedRange())
        var rows = all.substring(with: lines).components(separatedBy: "\n")
        let last = rows.last == "" ? rows.removeLast() : nil
        let full = rows.filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
        let off = !full.isEmpty && full.allSatisfy { $0.hasPrefix("//") }
        rows = rows.map { row in
            if off { return row.hasPrefix("// ") ? String(row.dropFirst(3)) : row.hasPrefix("//") ? String(row.dropFirst(2)) : row }
            return row.trimmingCharacters(in: .whitespaces).isEmpty ? row : "// " + row
        }
        let new = (rows + (last.map { [$0] } ?? [])).joined(separator: "\n")
        if change(TextChange(range: lines, text: new), undoName: "Comment") { setSelectedRange(NSRange(location: lines.location, length: (new as NSString).length)) }
    }

    func textViewDidChangeSelection(_ notification: Notification) {
        if pending.isEmpty, !isChanging { model?.cursorMoved(to: selectedRange().location) }
    }

    // MARK: colours

    func paint(_ marks: [Mark], _ problems: [Report.Problem]) {
        guard let layout = layoutManager, let storage = textStorage else { return }
        let all = NSRange(location: 0, length: storage.length)
        layout.removeTemporaryAttribute(.foregroundColor, forCharacterRange: all)
        layout.removeTemporaryAttribute(.spellingState, forCharacterRange: all)
        for mark in marks where mark.range.upperBound <= all.length {
            layout.addTemporaryAttribute(.foregroundColor, value: mark.ink.color, forCharacterRange: mark.range)
        }
        for problem in problems {
            layout.addTemporaryAttribute(.spellingState, value: 1, forCharacterRange: NSIntersectionRange(problem.range, all))
        }
        self.problems = problems
        needsDisplay = true
    }

    func light(_ ranges: [NSRange]) {
        guard ranges != lit else { return }
        for range in Set(lit).symmetricDifference(ranges) { boxes(range).forEach { setNeedsDisplay($0.insetBy(dx: -2, dy: -2)) } }
        lit = ranges
    }

    private func boxes(_ range: NSRange) -> [NSRect] {
        guard let layout = layoutManager, let container = textContainer, range.upperBound <= textStorage!.length else { return [] }
        var all: [NSRect] = []
        let glyphs = layout.glyphRange(forCharacterRange: range, actualCharacterRange: nil), origin = textContainerOrigin
        layout.enumerateEnclosingRects(forGlyphRange: glyphs, withinSelectedGlyphRange: NSRange(location: NSNotFound, length: 0), in: container) { rect, _ in
            all.append(rect.offsetBy(dx: origin.x, dy: origin.y))
        }
        return all
    }

    override func drawBackground(in dirty: NSRect) {
        super.drawBackground(in: dirty)
        NSColor.lit.setFill()
        for range in lit {
            for box in boxes(range) where box.intersects(dirty) {
                NSBezierPath(roundedRect: box.insetBy(dx: -1.5, dy: 1), xRadius: 4, yRadius: 4).fill()
            }
        }
        drawProblems(dirty)
    }

    /// What is wrong stands at the end of the line it is in, if there is room; the bar below the page always has all of it.
    private func drawProblems(_ dirty: NSRect) {
        guard let layout = layoutManager, let storage = textStorage, !problems.isEmpty else { return }
        let text = storage.string as NSString, origin = textContainerOrigin
        var done: Set<Int> = []
        for problem in problems where problem.start < text.length || text.length > 0 {
            let line = text.lineRange(for: NSRange(location: min(problem.start, text.length - 1), length: 0))
            guard done.insert(line.location).inserted else { continue }
            var end = line.upperBound
            while end > line.location, [10, 13].contains(text.character(at: end - 1)) { end -= 1 }
            guard end > line.location else { continue }
            let used = layout.lineFragmentUsedRect(forGlyphAt: layout.glyphIndexForCharacter(at: end - 1), effectiveRange: nil).offsetBy(dx: origin.x, dy: origin.y)
            let left = used.maxX + 18, room = bounds.width - left - 12
            guard room > 150, used.intersects(dirty.insetBy(dx: -4000, dy: 0)) else { continue }
            let style = NSMutableParagraphStyle()
            style.lineBreakMode = .byTruncatingTail
            let words = NSAttributedString(string: problem.text, attributes: [.font: NSFont.systemFont(ofSize: fontSize * 0.86), .foregroundColor: NSColor.problem, .paragraphStyle: style])
            let size = words.size(), width = min(room, ceil(size.width) + 16), box = NSRect(x: left, y: used.maxY - size.height - 5, width: width, height: size.height + 4)
            NSColor.problem.withAlphaComponent(0.12).setFill()
            NSBezierPath(roundedRect: box, xRadius: 5, yRadius: 5).fill()
            words.draw(in: box.insetBy(dx: 8, dy: 2))
        }
    }

    func scrollToTop(_ place: Int) {
        guard let layout = layoutManager, let container = textContainer, let scroll = enclosingScrollView, place < textStorage!.length else { return }
        layout.ensureLayout(for: container)
        let y = layout.lineFragmentRect(forGlyphAt: layout.glyphIndexForCharacter(at: place), effectiveRange: nil).minY
        let most = max(0, bounds.height - scroll.contentView.bounds.height + scroll.contentView.contentInsets.bottom)
        NSAnimationContext.runAnimationGroup { context in
            context.duration = 0.2
            scroll.contentView.animator().setBoundsOrigin(NSPoint(x: 0, y: min(most, y + textContainerInset.height - 10)))
        }
        scroll.reflectScrolledClipView(scroll.contentView)
    }
}

struct Editor: NSViewRepresentable {
    let model: SongModel
    let size: Double

    func makeNSView(context: Context) -> NSScrollView {
        let scroll = NSScrollView()
        scroll.documentView = model.editor
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.drawsBackground = true
        scroll.backgroundColor = .page
        return scroll
    }
    func updateNSView(_ scroll: NSScrollView, context: Context) { model.editor.use(size: size) }
}
