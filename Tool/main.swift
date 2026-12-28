import AVFoundation
import Foundation
import SongsheetCore

// noctave: Songsheet without the window. "noctave mcp" is the server for Claude and Codex.

setvbuf(stdout, nil, _IOLBF, 0)
let usage = """
    noctave guide                          the language guide
    noctave check song.song                problems, length and parts
    noctave measure song.song [part]       loudness, peaks and balance, as JSON
    noctave save song.song out.wav         also out.m4a, .mid, .musicxml, or a folder for separate tracks
    noctave loop song.song out.wav [part]  one round, to go round and round without a seam
    noctave import music.mid out.song      makes a song from a MIDI file
    noctave play song.song [seconds]       plays aloud until Ctrl+C
    noctave mcp                            server for Claude, Codex and other MCP clients
    """
func stop(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}
let words = Array(CommandLine.arguments.dropFirst())
func file(_ n: Int) -> URL {
    guard words.count > n else { stop(usage) }
    return URL(filePath: words[n])
}
func song(_ url: URL) throws -> (text: String, materials: Materials) {
    guard let text = try? String(contentsOf: url, encoding: .utf8) else { throw SongError("\(url.path) could not be read.") }
    let opened = SampleShelf().open(try Reader.shared.read(text), beside: url.deletingLastPathComponent())
    for line in opened.missing.values { FileHandle.standardError.write(Data((line + "\n").utf8)) }
    return (text, opened.materials)
}
/// The part that a word names, if there is one.
func place(_ n: Int, in text: String) throws -> Int? {
    guard words.count > n else { return nil }
    guard let place = try Reader.shared.read(text).place(words[n]) else { throw SongError("There is no part called \"\(words[n])\".") }
    return place
}

do {
    switch words.first {
    case "mcp": MCPServer.run()
    case "guide": print(Shipped.guide())
    case "check":
        let (text, _) = try song(file(1)), report = try Reader.shared.read(text)
        for problem in report.problems { print("\(words[1]):\(text.lineAndColumn(at: problem.start).line): \(problem.text)") }
        print("\(report.bars) bars, \(String(format: "%.1f", report.seconds)) seconds, \(report.events) notes and hits, \(report.problems.count) problems")
        exit(report.problems.isEmpty ? 0 : 1)
    case "measure":
        let (text, materials) = try song(file(1)), encoder = JSONEncoder()
        let place = try place(2, in: text)
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        encoder.keyEncodingStrategy = .convertToSnakeCase
        print(String(decoding: try encoder.encode(Measurements.measure(text, materials: materials, place: place)), as: UTF8.self))
    case "save":
        let (text, materials) = try song(file(1)), target = file(2)
        guard let kind = Exporter.Kind(ending: target.pathExtension) else { throw SongError("The file name ends in .wav, .m4a, .mid or .musicxml, or has no ending for a folder of tracks.") }
        print(try Exporter.save(text, materials: materials, as: kind, to: target).path)
    case "loop":
        let (text, materials) = try song(file(1)), target = file(2)
        guard target.pathExtension.lowercased() == "wav" else { throw SongError("A loop is a wav file, so the file name ends in .wav.") }
        print(try Exporter.save(text, materials: materials, as: .loop, to: target, place: place(3, in: text)).path)
    case "import":
        let source = file(1), target = file(2)
        guard let data = try? Data(contentsOf: source) else { throw SongError("\(source.path) could not be read.") }
        let made = try Exchange.song(midi: data, name: source.deletingPathExtension().lastPathComponent)
        for line in made.said { FileHandle.standardError.write(Data((line + "\n").utf8)) }
        do { try Data(made.text.utf8).write(to: target, options: .withoutOverwriting) } catch CocoaError.fileWriteFileExists { throw SongError("\(target.path) is there already.") }
        print(target.path)
    case "play":
        let (text, materials) = try song(file(1)), player = Player()
        player.failed = { stop($0) }
        player.play(.init(text: text, materials: materials))
        Thread.sleep(forTimeInterval: words.count > 2 ? Double(words[2]) ?? 10 : 86400)
        player.stop()
        player.finish()
    case "playtest": try playTest(song(file(1)), seconds: words.count > 2 ? Double(words[2]) ?? 20 : 20, output: words.count > 3 ? words[3] : nil)
    default: stop(usage)
    }
} catch { stop(error.localizedDescription) }
