import Foundation

/// A number on a track, as the reader understood it. It may move from one value to another.
public struct Knob: Codable, Sendable, Equatable {
    public let from: Double
    public let to: Double
    public let text: String
    public var moves: Bool { from != to }
}

/// What the reader says about a song. Places are in UTF-16 units, as NSString counts them.
public struct Report: Codable, Sendable, Equatable {
    public struct Problem: Codable, Sendable, Equatable {
        public let start: Int
        public let end: Int
        public let text: String
        public init(start: Int, end: Int, text: String) { (self.start, self.end, self.text) = (start, end, text) }
        public var range: NSRange { NSRange(location: start, length: max(0, end - start)) }
    }
    public struct Track: Codable, Sendable, Equatable, Identifiable {
        public let id: Int
        public let sound: String
        public let drum: String?
        public let kit: String
        /// It stands above the first part, and plays in all of them.
        public let shared: Bool
        public let mute: Bool
        public let solo: Bool
        public let silent: Bool
        public let bars: Int
        public let knobs: [String: Knob]
        public var name: String { (drum ?? sound) + (kit.isEmpty ? "" : " " + kit) }
        /// The name the engine gives its loudness under.
        public var meter: String { drum ?? sound }
    }
    public struct Section: Codable, Sendable, Equatable {
        public let name: String
        public let bars: Int
        public let seconds: Double
        public let tempo: Double
        public let beats: Double
        public let start: Int
        public let tracks: [Int]
        public let master: [String: Knob]
        public let buses: [Bus]
    }
    /// Lines that are mixed together first.
    public struct Bus: Codable, Sendable, Equatable {
        public let name: String
        public let knobs: [String: Knob]
    }
    public let tempo: Double
    public let swing: Double
    public let beats: Double
    public let volume: Double
    public let events: Int
    public let bars: Int
    public let seconds: Double
    /// The parts in the order they are played, as numbers of `sections`.
    public let order: [Int]
    public var problems: [Problem]
    public let samples: [String: String]
    public let sampleAt: [String: [Int]]
    /// Sounds and recordings that the song made itself.
    public let ownSounds: [String]
    /// The Scala files of the song's own scales, by their name.
    public let files: [String: String]
    /// Whether other files have to be opened before the song can sound as it should.
    public var needsFiles: Bool { !samples.isEmpty || !files.isEmpty }
    /// Sounds and samples made in this song.
    public let own: [String]
    public let master: [String: Knob]
    public let tracks: [Track]
    public let sections: [Section]

    public func track(_ id: Int) -> Track? { tracks.first { $0.id == id } }

    /// Finds a part by its name, or by its number in the play line, counted from 1.
    public func place(_ part: String) -> Int? {
        let wanted = part.trimmingCharacters(in: .whitespaces).lowercased()
        if let hit = order.firstIndex(where: { sections[$0].name.lowercased() == wanted }) { return hit }
        if let n = Int(wanted), order.indices.contains(n - 1) { return n - 1 }
        return nil
    }
}

/// A small change of a song's text.
public struct TextChange: Sendable, Equatable {
    public let range: NSRange
    public let text: String
    public init(range: NSRange, text: String) { (self.range, self.text) = (range, text) }
}

public enum Ink: Int, Sendable, CaseIterable { case word, drum, note, chord, section, rest, comment }
public struct Mark: Sendable, Equatable {
    public let ink: Ink
    public let range: NSRange
}

/// One drum line in the beat grid.
public struct BeatRow: Codable, Sendable, Identifiable, Equatable {
    public let id: Int
    public let bars: Int
    /// The signs of its steps, or nil if the bar is written another way.
    public let cells: [String]?
}

/// Everything the language knows.
public struct Catalog: Sendable {
    public struct Spec: Sendable, Equatable {
        public let isRate: Bool
        public let low: Double
        public let high: Double
        /// What it is when the song says nothing. Below `low` it means off.
        public let usual: Double
        public let about: String
    }
    public let version: String
    public let sounds: [String: String]
    /// The sounds in groups, for a list to choose from.
    public let groups: [Group]
    public struct Group: Sendable, Identifiable {
        public let name: String
        public let sounds: [String]
        public var id: String { name }
    }
    public let drums: [String: Int]
    public let kits: [String: String]
    /// Everything else there is, as titles with lines below them.
    public let more: [Group]
    public let words: [String: String]
    public let knobs: [String: Spec]
    public let master: [String: Spec]
    /// Hand drums, which have strokes instead of notes.
    public let hands: Set<String>
    /// The numbers that a bus takes.
    public let bus: Set<String>
    public let waves: [String]
    public let chords: [String]
    public let rates: [String]

    init(json: String) throws {
        guard let all = try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any] else {
            throw SongError("The language could not be read.")
        }
        func specs(_ key: String) -> [String: Spec] {
            (all[key] as? [String: [Any]] ?? [:]).mapValues { row in
                let number = { (i: Int) in (row.count > i ? row[i] as? Double : nil) ?? 0 }
                return Spec(isRate: row.first is String, low: number(0), high: number(1), usual: number(2), about: row.last as? String ?? "")
            }
        }
        version = all["version"] as? String ?? ""
        sounds = all["sounds"] as? [String: String] ?? [:]
        groups = (all["groups"] as? [[Any]] ?? []).compactMap { row in
            guard row.count == 2, let name = row[0] as? String, let sounds = row[1] as? [String] else { return nil }
            return Group(name: name, sounds: sounds)
        }
        more = (all["more"] as? [[Any]] ?? []).compactMap { row in
            guard row.count == 2, let name = row[0] as? String, let lines = row[1] as? [String] else { return nil }
            return Group(name: name, sounds: lines)
        }
        drums = all["drums"] as? [String: Int] ?? [:]
        kits = all["kits"] as? [String: String] ?? [:]
        words = all["words"] as? [String: String] ?? [:]
        knobs = specs("knobs")
        master = specs("master")
        hands = Set(all["hands"] as? [String] ?? [])
        bus = Set(all["bus"] as? [String] ?? [])
        waves = all["waves"] as? [String] ?? []
        chords = all["chords"] as? [String] ?? []
        rates = all["rates"] as? [String] ?? []
    }
}

/// Reads Noctave, and works out the text changes behind the mixer and the beat grid. Safe to use from any thread.
public final class Reader: @unchecked Sendable {
    public static let shared = Reader()

    public enum Holder: Sendable, Hashable {
        case track(Int), bus(String), master, part
        var key: Any {
            switch self {
            case .track(let id): id
            case .bus(let name): "bus:" + name
            case .master: "master"
            case .part: "part"
            }
        }
    }
    public enum Value: Sendable { case number(String), word, nothing }

    private let lock = NSLock()
    private var script: Script?

    public init() {}

    private func with<Result>(_ body: (Script) throws -> Result) throws -> Result {
        lock.lock()
        defer { lock.unlock() }
        if script == nil { script = try Script(files: ["tables", "reader", "pages"], root: "Pages") }
        return try body(script!)
    }

    public private(set) lazy var catalog: Catalog = {
        // the files are part of the app; without them nothing here can work
        try! with { try Catalog(json: $0.call($0.root, "catalog").toString()) }
    }()

    public func read(_ text: String) throws -> Report {
        try with { script in
            let json = try script.call(script.root, "report", [text]).toString() ?? ""
            return try JSONDecoder().decode(Report.self, from: Data(json.utf8))
        }
    }

    /// Whether a text is a Scala file with a scale in it.
    public func isScala(_ text: String) -> Bool {
        (try? with { try $0.call($0.root, "isScala", [text]).toBool() }) ?? false
    }

    /// The lines for a new recording. `offset` is where in it the part begins, in seconds.
    public func addTake(_ text: String, part: Int, name: String, file: String, offset: Double) -> TextChange? {
        change("addTake", [text, part, name, file, offset])
    }
    public func freeName(_ text: String, _ stem: String) -> String {
        (try? with { try $0.call($0.root, "free", [text, stem]).toString() }) ?? stem + "1"
    }

    public func marks(_ text: String) throws -> [Mark] {
        try with { script in
            script.look(try script.call(script.root, "marks", [text]), as: Int32.self) { all in
                stride(from: 0, to: all.count - all.count % 3, by: 3).compactMap { i in
                    Ink(rawValue: Int(all[i])).map {
                        Mark(ink: $0, range: NSRange(location: Int(all[i + 1]), length: Int(all[i + 2] - all[i + 1])))
                    }
                }
            }
        }
    }

    private func change(_ method: String, _ arguments: [Any]) -> TextChange? {
        try? with { script in
            let edit = try script.call(script.root, method, arguments)
            guard edit.isArray, let from = edit.atIndex(0)?.toInt32(), let to = edit.atIndex(1)?.toInt32(), let text = edit.atIndex(2)?.toString()
            else { return nil }
            return TextChange(range: NSRange(location: Int(from), length: Int(to - from)), text: text)
        }
    }

    public func put(_ text: String, part: Int, on holder: Holder, _ word: String, _ value: Value) -> TextChange? {
        let given: Any = switch value {
        case .number(let number): number
        case .word: true
        case .nothing: NSNull()
        }
        return change("put", [text, part, holder.key, word, given])
    }
    public func setTempo(_ text: String, part: Int, to tempo: Int) -> TextChange? { change("tempo", [text, part, tempo]) }
    public func addLine(_ text: String, part: Int, _ line: String) -> TextChange? { change("line", [text, part, line]) }
    public func addSound(_ text: String, part: Int, _ name: String) -> TextChange? { change("addSound", [text, part, name]) }

    public enum Step: Sendable { case next(Int), finer, grid }
    public func step(_ text: String, track: Int, bar: Int, _ step: Step) -> TextChange? {
        switch step {
        case .next(let n): change("step", [text, track, bar, "next", n])
        case .finer: change("step", [text, track, bar, "finer", 0])
        case .grid: change("step", [text, track, bar, "grid", 0])
        }
    }
    public func beat(_ text: String, part: Int, bar: Int) -> [BeatRow] {
        (try? with { script in
            let json = try script.call(script.root, "beat", [text, part, bar]).toString() ?? "[]"
            return try JSONDecoder().decode([BeatRow].self, from: Data(json.utf8))
        }) ?? []
    }
    /// A small song in which one sound, or one drum kit, can be heard.
    public func taste(_ text: String, sound: String, kit: String = "") -> String {
        (try? with { try $0.call($0.root, "taste", [text, sound, kit]).toString() }) ?? ""
    }
    /// A song with one note after another, a bar of six seconds for each, to play a sound by hand.
    func tones(_ text: String, sound: String, notes: [String]) -> String {
        (try? with { try $0.call($0.root, "tones", [text, sound, notes]).toString() }) ?? ""
    }
}

public extension String {
    /// Line and column, counted from 1, of a place in UTF-16 units.
    func lineAndColumn(at place: Int) -> (line: Int, column: Int) {
        let before = (self as NSString).substring(to: min(max(0, place), utf16.count))
        let last = before.range(of: "\n", options: .backwards).map { before[$0.upperBound...] } ?? before[...]
        return (before.reduce(1) { $1 == "\n" || $1 == "\r\n" ? $0 + 1 : $0 }, last.count + 1)
    }
}
