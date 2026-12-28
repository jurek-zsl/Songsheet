import Foundation

/// What an AI can do with songs. Files are only reached in the songs folder, or when the user has them open in the app.
final class MCPTools {
    static let instructions = """
        Songsheet plays music that is written as text, in a language called Noctave. When the user asks for music, you compose it \
        yourself: writing a song is writing text, like writing a small program, and you choose the chords, melody, beat and sounds. \
        No score is needed from the user. Many kinds of music are possible: other tunings and metres, orchestra, songs with words; \
        list_songs names a starter for each kind, and read_song shows how it is written. Read the guide before you write: call noctave_guide first. Then create_song, read what it says about problems, and fix them until there are none. You cannot hear \
        the result, so call measure_song and judge the numbers, and say to the user that you judged by measurement. play_song lets the \
        user hear it; while it plays, edit_song is heard from the next bar on. Write original music: never recreate an existing melody.
        """
    static let guideResource: [String: String] = [
        "uri": "noctave://guide", "name": "noctave-guide", "title": "Noctave language guide", "mimeType": "text/markdown",
    ]

    private static func tool(_ name: String, _ title: String, _ about: String, _ properties: [String: Any] = [:], needs: [String] = [], reads: Bool = false, outside: Bool = false) -> [String: Any] {
        [
            "name": name, "title": title, "description": about,
            "inputSchema": ["type": "object", "properties": properties, "required": needs, "additionalProperties": false] as [String: Any],
            "annotations": ["title": title, "readOnlyHint": reads, "destructiveHint": false, "idempotentHint": reads, "openWorldHint": outside] as [String: Any],
        ]
    }
    private static func text(_ about: String) -> [String: Any] { ["type": "string", "description": about] }
    private static let song = "The song's file: a name in the songs folder such as \"Rainy Day.song\", or a whole path."
    private static let part = "Only this part: its name, or its number in the play line, counted from 1."

    nonisolated(unsafe) static let list: [[String: Any]] = [
        tool("noctave_guide", "Read the language guide", "The whole guide to Noctave, the language songs are written in: every rule, sound, effect and limit, with examples. Read it before writing a song.", reads: true),
        tool("list_sounds", "List sounds", "All instruments, drums, drum kits, hand drums, effects with their ranges, words, chords, ways to play a note, scales, tunings and named rhythms, in short form.", reads: true),
        tool("list_songs", "List songs", "The songs in the songs folder, the songs open in the app, and the starter songs that come with it.", reads: true),
        tool("read_song", "Read a song", "The text of a song. Give either path or starter.", ["path": text(song), "starter": text("The name of a starter song, from list_songs.")], reads: true),
        tool("check_song", "Check a song", "Reads a song and gives every problem with its line and column, the length, and the parts. Give either path or text.", ["path": text(song), "text": text("Noctave text that is not in a file.")], reads: true),
        tool("create_song", "Create a song", "Makes a new .song file in the songs folder from text that you wrote in Noctave, and checks it. It never replaces a file.", ["name": text("The name of the song, without folders."), "text": text("The whole song in Noctave.")], needs: ["name", "text"]),
        tool(
            "edit_song", "Edit a song", "Changes a song and checks it. Give edits, or text for the whole song. If the song is open in the app, the change appears there, can be undone, and is heard from the next bar on if it is playing. The version before the change stays in the file's version history.",
            [
                "path": text(song), "text": text("The whole new text, in place of the old."),
                "edits": [
                    "type": "array", "description": "Small changes, made in order. Each old text must be in the song exactly once.",
                    "items": ["type": "object", "properties": ["old": text("The text to replace."), "new": text("What takes its place.")], "required": ["old", "new"], "additionalProperties": false] as [String: Any],
                ] as [String: Any],
            ], needs: ["path"]),
        tool(
            "measure_song", "Measure a song",
            "Renders a song without playing it and measures it, because you cannot hear it: length; loudness in LUFS (streaming services play at about -14, quiet music sits near -20); true peak; clipped samples; how the energy is spread from deep to bright in percent; stereo width (0 is mono, above 1 is mostly sides); the same for each part; and the level of each track before reverb and master. A track more than 20 dB below the others is hardly heard.",
            ["path": text(song), "text": text("Noctave text that is not in a file."), "part": text(part)], reads: true),
        tool(
            "render_song", "Save as a sound, MIDI or sheet music file", "Saves a song as a sound file, a MIDI file or MusicXML (sheet music for notation programs) in the folder Renders inside the songs folder. It never replaces a file.",
            ["path": text(song), "format": ["type": "string", "enum": ["m4a", "wav", "loop", "tracks", "mid", "musicxml"], "description": "m4a is small, wav is full quality, loop is a wav of one round (of the part, or of the whole song) that repeats without a seam and has loop points for samplers and games, tracks is a folder with one wav for each track, mid and musicxml hold the notes of the whole song without its sound and recordings. m4a if left out."] as [String: Any], "part": text(part)],
            needs: ["path"]),
        tool("import_midi", "Make a song from a MIDI file", "Reads a .mid file in the songs folder and makes a new song from it, as Noctave text with tempo, bars, parts, sounds and lines. Only for music that the user may use.", ["path": text("The MIDI file: a name in the songs folder, or a whole path inside it."), "name": text("The name of the new song. The name of the file if left out.")], needs: ["path"]),
        tool("open_song", "Open in the app", "Shows a song in the Songsheet app. Starts the app if needed.", ["path": text(song)], needs: ["path"]),
        tool(
            "play_song", "Play in the app", "Plays a song aloud in the Songsheet app, for the user to hear. It goes round and round until it is stopped. Starts the app if needed.",
            ["path": text(song), "part": text("Start from this part: its name, or its number in the play line, counted from 1."), "loop": ["type": "boolean", "description": "Play only that part, again and again."]], needs: ["path"]),
        tool("stop_playing", "Stop", "Stops the music in the app."),
        tool("playing_now", "What is playing", "Whether the app is running, which songs are open in it, and what it is playing.", reads: true),
    ]

    private let shelf = SampleShelf()
    private static let longest = 900.0

    func call(_ name: String, _ given: [String: Any], cancelled: () -> Bool) throws -> String {
        func say(_ key: String) throws -> String? {
            guard let value = given[key], !(value is NSNull) else { return nil }
            if let text = value as? String { return text }
            if key == "part", let number = value as? Int { return String(number) }
            throw SongError("\(key) must be text.")
        }
        func need(_ key: String) throws -> String {
            guard let value = try say(key) else { throw SongError("\(key) is missing.") }
            return value
        }
        /// A song from a file, or text on its own.
        func source() throws -> (text: String, folder: URL) {
            if let text = try say("text") { return (text, Places.songs) }
            guard let path = try say("path") else { throw SongError("Give a path or a text.") }
            let file = try find(path)
            return (try read(file), file.deletingLastPathComponent())
        }
        func placeOf(_ part: String?, in report: Report) throws -> Int? {
            guard let part else { return nil }
            if let place = report.place(part) { return place }
            throw SongError("There is no part called \"\(part)\" in the play line. The parts are: \(report.order.map { report.sections[$0].name }.joined(separator: ", ")).")
        }
        func ready(_ text: String, _ folder: URL) throws -> (report: Report, materials: Materials, missing: [String: String]) {
            let report = try Reader.shared.read(text)
            guard report.events > 0 else { throw SongError("There is no music in this song yet.\n" + Self.describe(report, text)) }
            guard report.seconds <= Self.longest else { throw SongError("This song is \(Int(report.seconds)) seconds long. Here, songs of up to 15 minutes can be rendered; the app itself can save longer ones.") }
            let opened = shelf.open(report, beside: folder, reach: .inside([Places.songs]))
            return (report, opened.materials, opened.missing)
        }

        switch name {
        case "noctave_guide": return Shipped.guide() + "\nNow you can write songs yourself: compose the text, then call create_song.\n"
        case "list_sounds": return Self.sounds
        case "list_songs": return try listSongs()
        case "read_song":
            if let starter = try say("starter") {
                guard let hit = Starter.all.first(where: { $0.name.lowercased() == starter.lowercased() }) else {
                    throw SongError("There is no starter called \"\(starter)\". The starters are: \(Starter.all.map(\.name).joined(separator: ", ")).")
                }
                return hit.text
            }
            return try read(find(need("path")))
        case "check_song":
            let (text, folder) = try source(), report = try Reader.shared.read(text)
            let missing = shelf.open(report, beside: folder, reach: .inside([Places.songs])).missing
            return Self.describe(report, text, missing)
        case "create_song":
            let text = try need("text"), file = try create(need("name"), text)
            return "Created \(file.path)\n" + Self.describe(try Reader.shared.read(text), text)
        case "edit_song":
            let file = try find(need("path")), old = try read(file)
            var text = old
            if let whole = try say("text") {
                guard given["edits"] == nil || given["edits"] is NSNull else { throw SongError("Give edits or text, not both.") }
                text = whole
            } else {
                guard let edits = given["edits"] as? [[String: Any]], !edits.isEmpty else { throw SongError("Give edits or text.") }
                for (i, edit) in edits.enumerated() {
                    guard let from = edit["old"] as? String, let to = edit["new"] as? String, !from.isEmpty else { throw SongError("Edit \(i + 1) needs an old and a new text.") }
                    let hits = text.ranges(of: from)
                    guard hits.count == 1 else { throw SongError("Nothing was changed: the old text of edit \(i + 1) is in the song \(hits.count) times, and it must be there once.") }
                    text.replaceSubrange(hits[0], with: to)
                }
            }
            try write(text, to: file)
            return "Saved \(file.path)\n" + Self.describe(try Reader.shared.read(text), text)
        case "measure_song":
            let (text, folder) = try source(), song = try ready(text, folder)
            let result = try Measurements.measure(text, materials: song.materials, place: placeOf(say("part"), in: song.report), cancelled: cancelled)
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.sortedKeys]
            encoder.keyEncodingStrategy = .convertToSnakeCase
            var lines = [String(decoding: try encoder.encode(result), as: UTF8.self)]
            if !song.report.problems.isEmpty { lines.append("The song has \(song.report.problems.count) problems; call check_song.") }
            return (lines + song.missing.values.sorted()).joined(separator: "\n")
        case "render_song":
            let file = try find(need("path")), text = try read(file), song = try ready(text, file.deletingLastPathComponent())
            guard let kind = Exporter.Kind(rawValue: try say("format") ?? "m4a") else { throw SongError("The format is m4a, wav, loop, tracks, mid or musicxml.") }
            let part = try say("part"), place = try placeOf(part, in: song.report)
            if kind.isNotes, place != nil { throw SongError("MIDI and MusicXML files are made of the whole song, so leave part out.") }
            let title = file.deletingPathExtension().lastPathComponent + (place.map { " - " + song.report.sections[song.report.order[$0]].name } ?? "") + (kind == .loop ? " loop" : "")
            let target = Places.songs.appending(path: "Renders").appending(path: Self.clean(title) + (kind.ending.isEmpty ? "" : "." + kind.ending))
            let saved = try Exporter.save(text, materials: song.materials, as: kind, to: target, place: place, cancelled: cancelled)
            if kind.isNotes { return "Saved \(saved.path)" + (song.report.sampleAt.isEmpty ? "" : "\nRecordings and sound files are not in it, only notes.") }
            return (["Saved \(saved.path)"] + song.missing.values.sorted()).joined(separator: "\n")
        case "import_midi":
            let path = (try need("path") as NSString).expandingTildeInPath
            let file = (path.hasPrefix("/") ? URL(filePath: path) : Places.songs.appending(path: path)).real
            guard file.isInside(Places.songs) else { throw SongError("\(file.lastPathComponent) is outside the songs folder (\(Places.songs.path)). Ask the user to put it there, or to open it with File, Import MIDI File in the app.") }
            guard let data = try? Data(contentsOf: file) else { throw SongError("There is no file at \(file.path).") }
            let name = try say("name") ?? file.deletingPathExtension().lastPathComponent, made = try Exchange.song(midi: data, name: name), new = try create(name, made.text)
            return (["Created \(new.path)"] + made.said + [Self.describe(try Reader.shared.read(made.text), made.text), "Read it with read_song: it holds the notes as they were in the file, and usually needs better sounds and a mix."]).joined(separator: "\n")
        case "open_song":
            let file = try find(need("path"))
            _ = try AppLink.askStarting(LinkRequest(.open, path: file.path))
            return "\(file.lastPathComponent) is open in Songsheet."
        case "play_song":
            let file = try find(need("path")), text = try read(file), report = try Reader.shared.read(text)
            guard report.events > 0 else { throw SongError("There is no music in this song yet.\n" + Self.describe(report, text)) }
            let place = try placeOf(say("part"), in: report)
            _ = try AppLink.askStarting(LinkRequest(.play, path: file.path, place: place, loop: given["loop"] as? Bool))
            return "Playing \(file.lastPathComponent)" + (place.map { " from \(report.sections[report.order[$0]].name)" } ?? "") + ". It goes on until it is stopped."
        case "stop_playing":
            return try AppLink.ask(LinkRequest(.stop)) == nil ? "The app is not running, so nothing is playing." : "Stopped."
        case "playing_now":
            guard let state = try AppLink.ask(LinkRequest(.status)) else { return "The app is not running." }
            var lines = ["Open songs: " + (state.open?.isEmpty == false ? state.open!.joined(separator: ", ") : "none")]
            if let now = state.playing {
                lines.append("Playing \(now.song): \(now.part.isEmpty ? "" : now.part + ", ")bar \(now.bar) of \(now.bars)\(now.looping ? ", this part again and again" : "")")
            } else { lines.append("Nothing is playing.") }
            return lines.joined(separator: "\n")
        default: throw SongError("There is no tool called \(name).")
        }
    }

    // MARK: files

    private func openFiles() -> [String] { ((try? AppLink.ask(LinkRequest(.status))) ?? nil)?.open ?? [] }

    /// Only .song files in the songs folder, or open in the app.
    private func find(_ path: String) throws -> URL {
        let expanded = (path as NSString).expandingTildeInPath
        var url = expanded.hasPrefix("/") ? URL(filePath: expanded) : Places.songs.appending(path: expanded)
        if url.pathExtension.lowercased() != "song" { url = url.appendingPathExtension("song") }
        url = url.real
        guard url.isInside(Places.songs) || openFiles().contains(where: { URL(filePath: $0).real.path == url.path }) else {
            throw SongError("\(path) is outside the songs folder (\(Places.songs.path)). Only songs in there can be reached, or songs the user has open in the Songsheet app.")
        }
        guard FileManager.default.fileExists(atPath: url.path) else { throw SongError("There is no song at \(url.path). Call list_songs.") }
        return url
    }
    /// What is open in the app may be newer than the file.
    private func read(_ url: URL) throws -> String {
        if openFiles().contains(where: { URL(filePath: $0).real.path == url.path }), let text = try AppLink.ask(LinkRequest(.read, path: url.path))?.text { return text }
        guard let text = try? String(contentsOf: url, encoding: .utf8) else { throw SongError("\(url.lastPathComponent) could not be read as text.") }
        return text
    }
    private func write(_ text: String, to url: URL) throws {
        if openFiles().contains(where: { URL(filePath: $0).real.path == url.path }), try AppLink.ask(LinkRequest(.write, path: url.path, text: text)) != nil { return }
        try Self.keepVersion(of: url)
        try Data(text.utf8).write(to: url, options: .atomic)
    }
    /// What was there stays in the version history of macOS (Browse All Versions in the app shows it), or in Songsheet's own folder.
    static func keepVersion(of url: URL) throws {
        let copy = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString + ".song")
        defer { try? FileManager.default.removeItem(at: copy) }
        try FileManager.default.copyItem(at: url, to: copy)
        do { try NSFileVersion.addOfItem(at: url, withContentsOf: copy) } catch {
            // some disks have no version history
            let old = Places.support.appending(path: "Earlier versions")
            try FileManager.default.createDirectory(at: old, withIntermediateDirectories: true)
            let time = Date().formatted(.iso8601.timeSeparator(.omitted))
            try FileManager.default.copyItem(at: url, to: old.appending(path: "\(url.deletingPathExtension().lastPathComponent) \(time) \(UUID().uuidString.prefix(4)).song"))
        }
    }
    static func clean(_ name: String) -> String {
        let plain = name.replacing(/[\/:\\\x00-\x1f]/, with: "-").trimmingCharacters(in: .whitespaces)
        return String(plain.drop { $0 == "." }.prefix(80))
    }
    private func create(_ name: String, _ text: String) throws -> URL {
        var plain = Self.clean(name)
        if plain.lowercased().hasSuffix(".song") { plain = String(plain.dropLast(5)) }
        guard !plain.isEmpty else { throw SongError("Give the song a name.") }
        try FileManager.default.createDirectory(at: Places.songs, withIntermediateDirectories: true)
        let url = Places.songs.appending(path: plain + ".song")
        do { try Data(text.utf8).write(to: url, options: .withoutOverwriting) } catch CocoaError.fileWriteFileExists {
            throw SongError("There is a song called \(url.lastPathComponent) already. Choose another name, or use edit_song.")
        }
        return url
    }
    private func listSongs() throws -> String {
        let folder = Places.songs, open = openFiles()
        var lines = ["Songs folder: \(folder.path)"]
        let found = FileManager.default.enumerator(at: folder, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])?.compactMap { $0 as? URL } ?? []
        let songs = found.filter { $0.pathExtension.lowercased() == "song" }.map { $0.real }.sorted { $0.path < $1.path }
        let root = folder.real.path + "/"
        lines += songs.prefix(500).map { "- " + $0.path.replacing(root, with: "", maxReplacements: 1) + (open.contains($0.path) ? " (open in the app)" : "") }
        if songs.isEmpty { lines.append("(no songs yet)") }
        let others = open.filter { path in !songs.contains { $0.path == path } }
        if !others.isEmpty { lines += ["", "Also open in the app:"] + others.map { "- " + $0 } }
        lines += ["", "Starters, for read_song:"] + Starter.all.map { "- \($0.name): \($0.about)" }
        return lines.joined(separator: "\n")
    }

    // MARK: words

    static func describe(_ report: Report, _ text: String, _ missing: [String: String] = [:]) -> String {
        var lines: [String] = []
        if report.problems.isEmpty && missing.isEmpty { lines.append("No problems.") } else {
            lines.append("\(report.problems.count + missing.count) problems:")
            lines += report.problems.map { problem in
                let (line, column) = text.lineAndColumn(at: problem.start)
                return "- line \(line), column \(column): \(problem.text)"
            }
            lines += missing.values.sorted().map { "- " + $0 }
        }
        let seconds = Int(report.seconds.rounded())
        lines.append("\(report.bars) bars, \(seconds / 60):\(String(format: "%02d", seconds % 60)), \(report.events) notes and hits.")
        if report.sections.count > 1 {
            lines.append("Parts: " + report.sections.map { "\($0.name.isEmpty ? "(start)" : $0.name) \($0.bars) bars at \(Int($0.tempo))" }.joined(separator: "; "))
            lines.append("Play order: " + report.order.map { report.sections[$0].name }.joined(separator: ", "))
        }
        // a line that does not fit evenly is often a miscount
        for part in report.sections {
            for id in part.tracks {
                if let track = report.track(id), track.bars > 0, part.bars % track.bars != 0 {
                    lines.append("Note: in \(part.name.isEmpty ? "the song" : part.name), \(track.name) has \(track.bars) bars and the part has \(part.bars), so its repeat is cut off.")
                }
            }
        }
        return lines.joined(separator: "\n")
    }

    private static var sounds: String {
        let all = Reader.shared.catalog
        func rows(_ list: [String: String]) -> [String] { list.sorted { $0.key < $1.key }.map { "- \($0.key): \($0.value)" } }
        func specs(_ list: [String: Catalog.Spec]) -> [String] {
            list.sorted { $0.key < $1.key }.map { "- \($0.key) \($0.value.isRate ? "(a length such as 1/8)" : "\(Int($0.value.low)) to \(Int($0.value.high))"): \($0.value.about)" }
        }
        return (["Noctave \(all.version)", "", "Sounds:"] + rows(all.sounds) + ["", "Drums: " + all.drums.filter { $0.value == 1 }.keys.sorted().joined(separator: ", ")]
            + ["Effects that fill their step: " + all.drums.filter { $0.value == 2 }.keys.sorted().joined(separator: ", "), "", "Drum kits:"] + rows(all.kits)
            + ["", "Words for a track:"] + rows(all.words) + ["", "Numbers for a track:"] + specs(all.knobs) + ["", "Numbers for master:"] + specs(all.master)
            + ["", "Chords, after a root such as C or F#: major, " + all.chords.filter { !$0.isEmpty }.joined(separator: ", ")]
            + all.more.flatMap { ["", $0.name + ":"] + $0.sounds.map { "- " + $0 } }).joined(separator: "\n")
    }
}
