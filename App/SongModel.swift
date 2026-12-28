import SongsheetCore
import AppKit
import Observation

/// One song as its window sees it. The text is the truth; everything else is read from it.
@Observable final class SongModel {
    @ObservationIgnored weak var document: SongDocument?
    @ObservationIgnored let editor = SongTextView.make()
    @ObservationIgnored private(set) var text = ""
    @ObservationIgnored private(set) var revision = 0
    @ObservationIgnored private var waiting: Task<Void, Never>?
    @ObservationIgnored private var edits: [(revision: Int, at: Int, old: Int, new: Int)] = []

    private(set) var report: Report
    private(set) var missing: [String: String] = [:]
    /// The place in the play line that the panels show and the loop uses.
    private(set) var place = 0
    /// The user chose a part, so the panels stop following the music.
    @ObservationIgnored private var held = false
    private(set) var loop: Int?
    var panelShown = UserDefaults.standard.object(forKey: "panel") as? Bool ?? true { didSet { UserDefaults.standard.set(panelShown, forKey: "panel") } }
    var message: Message?
    private(set) var saving: Double?
    @ObservationIgnored private var stopSaving = Flag()

    struct Message: Equatable {
        var text: String
        var file: URL?
        var isError = false
    }

    init() {
        report = (try? Reader.shared.read(""))!
        editor.model = self
    }

    var hasMusic: Bool { report.events > 0 }
    var isPlaying: Bool { Conductor.shared.owner === self }
    var folder: URL? { document?.fileURL?.deletingLastPathComponent() }
    /// The number of the part that is shown.
    var part: Int { report.order.indices.contains(place) ? report.order[place] : 0 }
    var section: Report.Section? { report.sections.indices.contains(part) ? report.sections[part] : nil }
    var tracks: [Report.Track] { section?.tracks.compactMap(report.track) ?? [] }

    var problems: [Report.Problem] {
        report.problems + missing.compactMap { name, why in
            guard let at = report.sampleAt[name] else { return nil }
            return Report.Problem(start: at[0], end: at[1], text: why)
        }.sorted { $0.start < $1.start }
    }

    // MARK: the text

    func start(with text: String) {
        editor.string = text
        edits = []
        revision += 1
        self.text = text
        editor.undoManager?.removeAllActions(withTarget: editor.textStorage!)
        refresh()
    }

    /// Called by the editor after every change.
    func textChanged(at: Int, old: Int, new: Int) {
        revision += 1
        edits.append((revision, at, old, new))
        if edits.count > 3000 { edits.removeFirst(1000) }
        text = editor.string
        waiting?.cancel()
        waiting = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(120))
            guard !Task.isCancelled, let self else { return }
            let text = self.text, revision = self.revision
            let read = await Task.detached(priority: .userInitiated) { (try? Reader.shared.read(text), (try? Reader.shared.marks(text)) ?? []) }.value
            guard revision == self.revision, let report = read.0 else { return }
            document?.invalidateRestorableState()
            self.show(report, read.1)
        }
    }

    /// Reads the text now, for changes that come from a button.
    private func refresh() {
        waiting?.cancel()
        if let report = try? Reader.shared.read(text) { show(report, (try? Reader.shared.marks(text)) ?? []) }
    }

    private func show(_ report: Report, _ marks: [Mark]) {
        if report != self.report { self.report = report }
        if place >= report.order.count { place = 0 }
        if let loop, loop >= report.order.count { self.loop = nil }
        editor.paint(marks, problems)
        look(for: report)
        if isPlaying, hasMusic { Conductor.shared.changed(self) }
    }

    /// Whether the sound files that the song names can be opened.
    private func look(for report: Report) {
        guard report.needsFiles || !missing.isEmpty else { return }
        let folder = folder, revision = revision
        Task {
            let found = await Task.detached { Conductor.shelf.open(report, beside: folder).missing }.value
            guard revision == self.revision, found != missing else { return }
            missing = found
            editor.paint((try? Reader.shared.marks(text)) ?? [], problems)
        }
    }

    /// Where a piece of an older version of the text is now, or nil if it was changed itself.
    func moved(_ range: NSRange, from version: Int) -> NSRange? {
        var range = range
        for edit in edits where edit.revision > version {
            if edit.at + edit.old <= range.location { range.location += edit.new - edit.old } else if edit.at < range.upperBound { return nil }
        }
        return range.upperBound <= editor.textStorage!.length ? range : nil
    }

    func apply(_ change: TextChange?, undoName: String) {
        // a field that is only looked at sends its number too
        guard let change, (text as NSString).substring(with: change.range) != change.text, editor.change(change, undoName: undoName) else { return }
        refresh()
    }
    /// Changes only what is different, so the cursor and the lights stay where they are.
    func replaceAll(with new: String, undoName: String) {
        let old = Array(text.utf16), fresh = Array(new.utf16)
        var a = 0, b = 0
        while a < min(old.count, fresh.count), old[a] == fresh[a] { a += 1 }
        while b < min(old.count, fresh.count) - a, old[old.count - 1 - b] == fresh[fresh.count - 1 - b] { b += 1 }
        // never cut a character that takes two units
        if a > 0, UTF16.isLeadSurrogate(old[a - 1]) { a -= 1 }
        if b > 0, UTF16.isTrailSurrogate(old[old.count - b]) { b -= 1 }
        guard a + b < max(old.count, fresh.count) else { return }
        apply(TextChange(range: NSRange(location: a, length: old.count - a - b), text: String(decoding: fresh[a..<fresh.count - b], as: UTF16.self)), undoName: undoName)
    }

    // MARK: the panels change the text

    func put(_ holder: Reader.Holder, _ word: String, _ value: Reader.Value) {
        apply(Reader.shared.put(text, part: part, on: holder, word, value), undoName: "Change \(word.capitalized)")
    }
    func changeTempo(by step: Int) { setTempo(Int((section?.tempo ?? report.tempo).rounded()) + step) }
    func setTempo(_ tempo: Int) { apply(Reader.shared.setTempo(text, part: part, to: tempo), undoName: "Change Tempo") }
    func add(sound: String) { apply(Reader.shared.addSound(text, part: part, sound), undoName: "Add \(sound.capitalized)") }
    func add(drum: String) { apply(Reader.shared.addLine(text, part: part, drum + ": ................"), undoName: "Add \(drum.capitalized)") }
    func step(track: Int, bar: Int, _ step: Reader.Step) { apply(Reader.shared.step(text, track: track, bar: bar, step), undoName: "Change Beat") }

    func show(_ problem: Report.Problem) {
        let range = NSIntersectionRange(problem.range, NSRange(location: 0, length: editor.textStorage!.length))
        editor.window?.makeFirstResponder(editor)
        editor.setSelectedRange(range)
        editor.scrollRangeToVisible(range)
        editor.showFindIndicator(for: range)
    }
    func showNextProblem() {
        let at = editor.selectedRange().location
        if let next = problems.first(where: { $0.start > at }) ?? problems.first { show(next) }
    }

    // MARK: playing

    func togglePlay() {
        if isPlaying { Conductor.shared.stop() } else { play(from: loop ?? 0) }
    }
    func play(from place: Int) {
        refresh()
        guard hasMusic else {
            message = Message(text: "There is no music on this page yet.")
            return
        }
        message = nil
        held = false
        if loop != nil { loop = place }
        Conductor.shared.play(self, from: place)
    }
    func toggleLoop() {
        if loop == nil { loop = place } else { loop = nil }
        if isPlaying { Conductor.shared.changed(self) }
    }
    func setLoop(_ on: Bool) { if on != (loop != nil) { toggleLoop() } }

    /// Shows a part, and goes there if the music plays.
    func choose(_ place: Int) {
        guard report.order.indices.contains(place) else { return }
        self.place = place
        held = true
        if loop != nil { loop = place }
        if isPlaying { Conductor.shared.jump(self, to: place) } else { showInText() }
    }
    func step(_ by: Int) { choose((place + by + report.order.count) % max(1, report.order.count)) }
    private func showInText() {
        guard let section, !section.name.isEmpty else { return }
        editor.scrollToTop(section.start)
    }
    func follow(_ place: Int) { if !held, place != self.place, report.order.indices.contains(place) { self.place = place } }
    /// The cursor went to another part: show that one.
    func cursorMoved(to at: Int) {
        guard !isPlaying || held, let now = report.sections.lastIndex(where: { !$0.name.isEmpty && $0.start <= at }), now != part, let first = report.order.firstIndex(of: now) else { return }
        place = first
    }

    // MARK: recording

    /// A take that is being made.
    @Observable final class Take {
        let recorder: Recorder
        let place: Int
        var peak: Float = 0
        var seconds = 0.0
        @ObservationIgnored var timer: Timer?
        @ObservationIgnored var heard: UInt64?
        init(_ recorder: Recorder, place: Int) { (self.recorder, self.place) = (recorder, place) }
    }
    private(set) var take: Take?

    func toggleRecording() { if take == nil { record() } else { stopRecording() } }

    /// Records, and plays the song from the part that is shown, so that there is something to sing to.
    private func record() {
        refresh()
        message = nil
        let place = place
        Task {
            guard await Recorder.allowed() else {
                message = Message(text: "Songsheet may not use the microphone. You can allow it in System Settings, under Privacy & Security, Microphone.", isError: true)
                return
            }
            guard take == nil else { return }
            let folder = (folder ?? Places.songs).appending(path: "Recordings", directoryHint: .isDirectory)
            let name = Reader.shared.freeName(text, "take")
            var number = 1
            let song = (document?.displayName as NSString?)?.deletingPathExtension ?? "Song"
            var file = folder.appending(path: "\(song) \(name).wav")
            while FileManager.default.fileExists(atPath: file.path) {
                number += 1
                file = folder.appending(path: "\(song) \(name) (\(number)).wav")
            }
            let recorder = Recorder(to: file)
            do { try recorder.start() } catch {
                message = Message(text: error.localizedDescription, isError: true)
                return
            }
            let take = Take(recorder, place: place)
            self.take = take
            if loop != nil { loop = nil }
            if hasMusic { play(from: place) }
            let timer = Timer(timeInterval: 0.05, repeats: true) { _ in MainActor.assumeIsolated { [weak self] in self?.lookAtTake() } }
            RunLoop.main.add(timer, forMode: .common)
            take.timer = timer
        }
    }
    private func lookAtTake() {
        guard let take else { return }
        if take.heard == nil, isPlaying { take.heard = Conductor.shared.firstHeard() }
        let now = take.recorder.look()
        take.peak = max(now.peak, take.peak * 0.85)
        take.seconds = now.seconds
        if now.trouble != nil || now.seconds >= Recorder.longest { stopRecording() }
    }
    func stopRecording() {
        guard let take else { return }
        take.timer?.invalidate()
        let heard = take.heard ?? (isPlaying ? Conductor.shared.firstHeard() : nil)
        let offset = take.recorder.stop(heard: heard), trouble = take.recorder.look().trouble, long = take.seconds, file = take.recorder.file
        if isPlaying { Conductor.shared.stop() }
        self.take = nil
        guard long > 0.05 else {
            try? FileManager.default.removeItem(at: file)
            message = Message(text: "Nothing was recorded. \(trouble ?? "")", isError: true)
            return
        }
        add(take: file, at: take.place, offset: hasMusic ? offset : 0)
        message = Message(text: trouble.map { "The recording stopped early: \($0)" } ?? "Recorded \(file.lastPathComponent)", file: file, isError: trouble != nil)
    }
    /// Writes the lines for a recording that belongs to the start of a part.
    func add(take file: URL, at place: Int, offset: Double) {
        let part = report.order.indices.contains(place) ? report.order[place] : 0, name = Reader.shared.freeName(text, "take")
        let path = folder.map { file.isInside($0) ? file.real.path.dropFirst($0.real.path.count + 1).description : nil } ?? nil
        apply(Reader.shared.addTake(text, part: part, name: name, file: path ?? (file.path as NSString).abbreviatingWithTildeInPath, offset: offset), undoName: "Add Recording")
    }

    // MARK: keys

    var keysShown = false { didSet { Hands.shared.shown(keysShown, for: self) } }
    /// Notes that are being recorded from a keyboard.
    struct KeyTake {
        let part: Int, place: Int, bars: Int, sound: String
        var first: Int?
        var down: [Int: Exchange.Press] = [:]
        var done: [Exchange.Press] = []
    }
    private(set) var keyTake: KeyTake?

    func toggleKeyTake() {
        if keyTake != nil { return endKeyTake() }
        refresh()
        guard hasMusic, let section else {
            message = Message(text: "Write something to play along with first, such as  kick: x...x...x...x...")
            return
        }
        keysShown = true
        if isPlaying { Conductor.shared.stop() }  // stopping ends a take, so it comes before the new one
        keyTake = KeyTake(part: part, place: place, bars: section.bars, sound: Hands.shared.sound)
        play(from: place)
        if !isPlaying { keyTake = nil }
    }
    /// A key went down (force above 0) or up while notes are recorded. True until the part is over.
    func key(_ note: Int, force: Int, at moment: Player.Moment?) {
        guard keyTake != nil, let moment else { return }
        if keyTake!.first == nil { keyTake!.first = moment.bar.number - moment.bar.bar }
        let bar = moment.bar.number - keyTake!.first!
        if let was = keyTake!.down.removeValue(forKey: note) {
            keyTake!.done.append(.init(bar: was.bar, through: was.through, endBar: min(bar, keyTake!.bars), endThrough: bar < keyTake!.bars ? moment.through : 0, key: note, force: was.force))
        }
        if force > 0, bar < keyTake!.bars { keyTake!.down[note] = .init(bar: bar, through: moment.through, endBar: bar, endThrough: 1, key: note, force: force) }
    }
    /// The music went on: a take ends with its part.
    func keyTakeHeard(_ bar: Player.Bar) {
        guard keyTake != nil else { return }
        if keyTake!.first == nil { keyTake!.first = bar.number - bar.bar }
        if bar.number - keyTake!.first! >= keyTake!.bars { endKeyTake() }
    }
    func endKeyTake() {
        guard let take = keyTake else { return }
        keyTake = nil
        let rest = take.down.values.map { Exchange.Press(bar: $0.bar, through: $0.through, endBar: take.bars, endThrough: 0, key: $0.key, force: $0.force) }
        let line = (try? Exchange.line(text, part: take.part, take.done + rest, sound: take.sound)) ?? ""
        if line.isEmpty { message = Message(text: "No keys were pressed, so nothing was written.") } else {
            apply(Reader.shared.addLine(text, part: take.part, line), undoName: "Record Keys")
        }
    }

    // MARK: sound files

    func export(_ kind: Exporter.Kind, to url: URL, place: Int? = nil) {
        guard saving == nil else { return }
        saving = 0
        message = nil
        let text = text, report = report, folder = folder, flag = Flag()
        stopSaving = flag
        Task {
            let result = await Task.detached(priority: .userInitiated) { () -> Result<URL, Error> in
                Result {
                    var said = 0.0
                    return try Exporter.save(
                        text, materials: Conductor.shelf.open(report, beside: folder).materials, as: kind, to: url, replacing: true, place: place,
                        progress: { done in
                            guard done - said > 0.01 || done == 1 else { return }
                            said = done
                            Task { @MainActor in if self.saving != nil { self.saving = done } }
                        }, cancelled: { flag.isSet })
                }
            }.value
            saving = nil
            switch result {
            case .success(let file):
                message = Message(text: "Saved \(file.lastPathComponent)" + (kind.isNotes && !report.sampleAt.isEmpty ? ". Recordings and sound files are not in it, only notes." : ""), file: file)
            case .failure(is CancellationError): message = nil
            case .failure(let error): message = Message(text: "The song could not be saved. \(error.localizedDescription)", isError: true)
            }
        }
    }
    func cancelExport() { stopSaving.set() }
}

/// A flag that can be set from anywhere.
nonisolated final class Flag: @unchecked Sendable {
    private let lock = NSLock()
    private var value = false
    var isSet: Bool { lock.withLock { value } }
    func set() { lock.withLock { value = true } }
}
