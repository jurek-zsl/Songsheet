import SongsheetCore
import AppKit
import SwiftUI
import UniformTypeIdentifiers

extension UTType { static let song = UTType(exportedAs: "io.github.jurek-zsl.songsheet.song", conformingTo: .plainText) }

@objc(SongDocument) final class SongDocument: NSDocument {
    let model = SongModel()

    override init() {
        super.init()
        model.document = self
        hasUndoManager = true
    }
    override nonisolated class var autosavesInPlace: Bool { true }
    override nonisolated class func canConcurrentlyReadDocuments(ofType typeName: String) -> Bool { false }

    override func makeWindowControllers() {
        let host = NSHostingController(rootView: SongWindow(model: model))
        host.sceneBridgingOptions = [.toolbars]
        host.sizingOptions = [.minSize]
        let window = NSWindow(contentViewController: host)
        window.styleMask = [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView]
        window.toolbarStyle = .unified
        window.tabbingMode = .preferred
        window.setContentSize(NSSize(width: 1080, height: 700))
        window.center()
        let controller = NSWindowController(window: window)
        controller.shouldCascadeWindows = true
        addWindowController(controller)
        window.initialFirstResponder = model.editor
    }

    /// Opens a starter as a new song without a file, so the starter itself never changes.
    static func start(from starter: Starter) { start(starter.text, name: starter.name) }
    static func start(_ text: String, name: String, saying message: SongModel.Message? = nil) {
        let document = SongDocument()
        document.model.start(with: text)
        document.model.message = message
        document.displayName = name
        document.fileType = UTType.song.identifier
        NSDocumentController.shared.addDocument(document)
        document.makeWindowControllers()
        document.showWindows()
    }
    /// A MIDI file becomes a new song without a file; the MIDI file itself never changes.
    static func start(midi file: URL) throws {
        let name = file.deletingPathExtension().lastPathComponent
        let made = try Exchange.song(midi: Data(contentsOf: file), name: name)
        start(made.text, name: name, saying: .init(text: (["This song was made from \(file.lastPathComponent)."] + made.said).joined(separator: " ")))
    }

    override func data(ofType typeName: String) throws -> Data { Data(model.text.utf8) }
    override nonisolated func read(from data: Data, ofType typeName: String) throws {
        var text = String(data: data, encoding: .utf8)
        if text == nil {
            var found: NSString?
            if NSString.stringEncoding(for: data, convertedString: &found, usedLossyConversion: nil) != 0 { text = found as String? }
        }
        guard let text else { throw CocoaError(.fileReadInapplicableStringEncoding) }
        MainActor.assumeIsolated { model.start(with: text) }
    }

    // A song that was never saved comes back too when the app opens again, also one that was not changed yet.
    override func encodeRestorableState(with coder: NSCoder) {
        super.encodeRestorableState(with: coder)
        guard fileURL == nil else { return }
        coder.encode(model.text as NSString, forKey: "song")
        coder.encode(displayName as NSString?, forKey: "name")
    }
    override func restoreState(with coder: NSCoder) {
        super.restoreState(with: coder)
        guard fileURL == nil else { return }
        if let name = coder.decodeObject(of: NSString.self, forKey: "name") { displayName = name as String }
        if model.text.isEmpty, let text = coder.decodeObject(of: NSString.self, forKey: "song") { model.start(with: text as String) }
    }

    /// Another program changed the file. If nothing here is unsaved, follow it; the music follows too.
    override nonisolated func presentedItemDidChange() {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, let url = self.fileURL, !self.isDocumentEdited,
                    let date = (try? FileManager.default.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date, date != self.fileModificationDate,
                    let text = try? String(contentsOf: url, encoding: .utf8)
                else { return }
                self.fileModificationDate = date
                if text != self.model.text {
                    self.model.replaceAll(with: text, undoName: "Change by Another Program")
                    self.updateChangeCount(.changeCleared)
                }
            }
        }
    }

    override func close() {
        if model.take != nil { model.stopRecording() }
        if Conductor.shared.owner === model { Conductor.shared.stop() }
        super.close()
    }

    // MARK: the menus

    @objc func togglePlay(_ sender: Any?) { model.togglePlay() }
    @objc func playHere(_ sender: Any?) { model.play(from: model.place) }
    @objc func toggleLoop(_ sender: Any?) { model.toggleLoop() }
    @objc func toggleRecording(_ sender: Any?) { model.toggleRecording() }
    @objc func nextPart(_ sender: Any?) { model.step(1) }
    @objc func previousPart(_ sender: Any?) { model.step(-1) }
    @objc func faster(_ sender: Any?) { model.changeTempo(by: 2) }
    @objc func slower(_ sender: Any?) { model.changeTempo(by: -2) }
    @objc func nextProblem(_ sender: Any?) { model.showNextProblem() }
    @objc func togglePanel(_ sender: Any?) { withAnimation { model.panelShown.toggle() } }
    @objc func exportSong(_ sender: NSMenuItem) { export([.m4a, .wav, .tracks, .mid, .musicxml, .loop][sender.tag]) }
    @objc func toggleKeys(_ sender: Any?) { withAnimation(.snappy(duration: 0.2)) { model.keysShown.toggle() } }
    @objc func toggleKeyTake(_ sender: Any?) { model.toggleKeyTake() }

    override func validateUserInterfaceItem(_ item: any NSValidatedUserInterfaceItem) -> Bool {
        let menu = item as? NSMenuItem, music = model.hasMusic
        switch item.action {
        case #selector(togglePlay(_:)):
            menu?.title = model.isPlaying ? "Stop" : "Play"
            return music || model.isPlaying
        case #selector(toggleLoop(_:)):
            menu?.state = model.loop == nil ? .off : .on
            return music
        case #selector(toggleRecording(_:)):
            menu?.title = model.take == nil ? "Record" : "Stop Recording"
            return true
        case #selector(toggleKeys(_:)):
            menu?.title = model.keysShown ? "Hide Keyboard" : "Show Keyboard"
            return true
        case #selector(toggleKeyTake(_:)):
            menu?.title = model.keyTake == nil ? "Record Keys" : "Stop Recording Keys"
            return music
        case #selector(playHere(_:)), #selector(faster(_:)), #selector(slower(_:)): return music
        case #selector(nextPart(_:)), #selector(previousPart(_:)): return model.report.order.count > 1
        case #selector(nextProblem(_:)): return !model.problems.isEmpty
        case #selector(exportSong(_:)): return music && model.saving == nil
        case #selector(togglePanel(_:)):
            menu?.title = model.panelShown ? "Hide Side Panel" : "Show Side Panel"
            return true
        default: return super.validateUserInterfaceItem(item)
        }
    }

    // MARK: sound files

    func export(_ kind: Exporter.Kind) {
        guard let window = windowForSheet else { return }
        let panel = NSSavePanel()
        let name = (displayName as NSString).deletingPathExtension, place = model.place
        panel.nameFieldStringValue = name
        panel.directoryURL = fileURL?.deletingLastPathComponent() ?? Places.songs.deletingLastPathComponent()
        panel.canCreateDirectories = true
        switch kind {
        case .m4a: (panel.allowedContentTypes, panel.message) = ([UTType("com.apple.m4a-audio")!], "A small file, good for sharing.")
        case .wav: (panel.allowedContentTypes, panel.message) = ([.wav], "Full quality, sixteen bits.")
        case .loop:
            panel.allowedContentTypes = [.wav]
            let part = model.report.sections.indices.contains(model.part) ? model.report.sections[model.part].name.replacing("/", with: "-") : ""
            panel.nameFieldStringValue = name + (part.isEmpty ? "" : " - " + part) + " loop"
            panel.message = "One round of the part that is shown, which repeats without a seam. Has loop points for samplers and games."
        case .mid: (panel.allowedContentTypes, panel.message) = ([.midi], "The notes, for other music programs. Your own sounds become the nearest usual ones.")
        case .musicxml: (panel.allowedContentTypes, panel.message) = ([UTType(filenameExtension: "musicxml") ?? .xml], "Sheet music, for notation programs.")
        case .tracks:
            panel.allowedContentTypes = [.folder]
            panel.nameFieldStringValue = name + " Tracks"
            panel.message = "A folder with one wav file for each track of each part, without the shared reverb, echo and master, and one of everything together."
        }
        panel.beginSheetModal(for: window) { [self] answer in
            guard answer == .OK, let url = panel.url else { return }
            model.export(kind, to: url, place: kind == .loop ? place : nil)
        }
    }
}

/// Opens MIDI files as new songs, wherever they come from: the Open panel, the Dock or the Finder.
final class SongDocuments: NSDocumentController {
    override func openDocument(withContentsOf url: URL, display: Bool, completionHandler: @escaping (NSDocument?, Bool, (any Error)?) -> Void) {
        guard ["mid", "midi", "kar"].contains(url.pathExtension.lowercased()) else { return super.openDocument(withContentsOf: url, display: display, completionHandler: completionHandler) }
        do {
            try SongDocument.start(midi: url)
            completionHandler(documents.last, false, nil)
        } catch { completionHandler(nil, false, error) }
    }
    @objc func importMIDI(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.midi]
        panel.message = "The MIDI file becomes a new song. The file itself stays as it is."
        panel.prompt = "Import"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do { try SongDocument.start(midi: url) } catch { presentError(error) }
    }
}
