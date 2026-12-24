import SongsheetCore
import AppKit

/// What the app does when the noctave tool asks, which it does for Claude and Codex.
enum Answers {
    static func answer(_ request: LinkRequest) async -> LinkReply {
        do { return try await act(request) } catch { return LinkReply(error: error.localizedDescription) }
    }

    private static var documents: [SongDocument] { NSDocumentController.shared.documents.compactMap { $0 as? SongDocument } }
    private static func isOpen(_ url: URL) -> SongDocument? {
        documents.first { $0.fileURL?.real.path == url.real.path }
    }

    private static func act(_ request: LinkRequest) async throws -> LinkReply {
        switch request.action {
        case .status:
            let now = Conductor.shared, bar = now.bar
            return LinkReply(
                open: documents.compactMap { $0.fileURL?.real.path },
                playing: now.owner.map {
                    let order = $0.report.order, first = order.indices.contains(now.began) ? $0.report.sections[order[now.began]] : nil
                    return .init(
                        song: (($0.document?.displayName ?? "") as NSString).deletingPathExtension, path: $0.document?.fileURL?.path, part: bar?.name ?? first?.name ?? "", bar: (bar?.bar ?? 0) + 1,
                        bars: bar?.bars ?? first?.bars ?? 0, looping: $0.loop != nil)
                })
        case .stop:
            Conductor.shared.stop()
            return LinkReply()
        case .read:
            guard let document = try open(request) else { throw SongError("This song is not open.") }
            return LinkReply(text: document.model.text)
        case .write:
            guard let document = try open(request), let text = request.text else { throw SongError("This song is not open.") }
            document.model.replaceAll(with: text, undoName: "Edit by AI")
            try await document.saveNow()
            return LinkReply()
        case .open:
            _ = try await show(request)
            return LinkReply()
        case .play:
            let model = try await show(request).model
            if let loop = request.loop { model.setLoop(loop) }
            model.play(from: request.place ?? model.loop ?? 0)
            guard model.isPlaying else { throw SongError("There is no music in this song yet.") }
            return LinkReply()
        }
    }
    private static func open(_ request: LinkRequest) throws -> SongDocument? {
        guard let path = request.path else { throw SongError("Which song?") }
        return isOpen(URL(filePath: path))
    }
    /// The tool checks this too, but the app does not rely on it.
    private static func show(_ request: LinkRequest) async throws -> SongDocument {
        guard let path = request.path else { throw SongError("Which song?") }
        let url = URL(filePath: path)
        if let document = isOpen(url) {
            document.showWindows()
            return document
        }
        guard url.pathExtension.lowercased() == "song", url.isInside(Places.songs) else { throw SongError("This song is outside the songs folder.") }
        let (document, _) = try await NSDocumentController.shared.openDocument(withContentsOf: url, display: true)
        guard let song = document as? SongDocument else { throw SongError("This is not a song.") }
        return song
    }
}

extension SongDocument {
    func saveNow() async throws {
        guard let url = fileURL else { return }
        try await save(to: url, ofType: fileType ?? "", for: .saveOperation)
    }
}
