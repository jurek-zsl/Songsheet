import Foundation

/// One recording of a SoundFont or SFZ instrument, and which notes it is for.
public struct Zone: Sendable, Equatable {
    /// Notes, and how hard they are played (1 to 127).
    public var low = 0, high = 127, soft = 1, loud = 127
    /// The note that was recorded, how far it is off in cents, and how many cents one key is (0: always the same pitch).
    public var root = 60, cents = 0.0, track = 100.0
    public var gain = 1.0, pan = 0.0
    /// Seconds, and how loud it stays, from 0 to 1.
    public var hold = 0.0, attack = 0.0, decay = 0.0, sustain = 1.0, release = 0.05
    /// The part that goes round while the note is held: 0 never, 1 always, 2 only while it is held.
    public var loop = 0, start = 0, end = 0
    public var rate = 44100.0
    /// Which recordings of the bank these are, for left and right.
    public var left = 0, right = 0
}

/// An instrument made of many recordings, from a file of the user's.
public struct SoundBank: Sendable {
    public let zones: [Zone]
    public let recordings: [[Float]]
    public let name: String

    static let extensions = ["sf2", "sf3", "sfz"]
    /// About four minutes of sound for one instrument, all recordings together.
    static let most = 24_000_000

    /// "~/Sounds/piano.sf2 Grand Piano" is a file and the sound in it.
    static func split(_ words: String) -> (path: String, choice: String)? {
        guard let hit = words.firstMatch(of: #/(?i)^(.*?\.(?:sf2|sf3|sfz))(?:\s+(.+?))?\s*$/#) else { return nil }
        return (String(hit.1), hit.2.map(String.init) ?? "")
    }

    static func read(_ url: URL, _ choice: String, open: (URL) throws -> Wave, allowed: (URL) -> Bool) throws -> SoundBank {
        switch url.pathExtension.lowercased() {
        case "sfz": return try SFZ.read(url, open: open, allowed: allowed)
        case "sf3": throw SongError("SF3 files are packed SoundFonts, which cannot be read here. Save it as .sf2 first.")
        default: return try SoundFont(url).instrument(choice)
        }
    }
}

/// Numbers in a file, lowest byte first. Reading past the end is an error, never a crash.
struct Bytes {
    let data: Data
    func u8(_ at: Int) throws -> Int {
        guard at >= 0, at < data.count else { throw SongError("this SoundFont is damaged.") }
        return Int(data[data.startIndex + at])
    }
    func u16(_ at: Int) throws -> Int { try u8(at) | u8(at + 1) << 8 }
    func i16(_ at: Int) throws -> Int { Int(Int16(truncatingIfNeeded: try u16(at))) }
    func u32(_ at: Int) throws -> Int { try u16(at) | u16(at + 2) << 16 }
    func word(_ at: Int, _ count: Int) throws -> String {
        guard at >= 0, count >= 0, at + count <= data.count else { throw SongError("this SoundFont is damaged.") }
        let bytes = data[(data.startIndex + at)..<(data.startIndex + at + count)].prefix { $0 != 0 }
        return String(decoding: bytes, as: UTF8.self).trimmingCharacters(in: .whitespaces)
    }
}

/// A .sf2 file.
struct SoundFont {
    private let file: Bytes
    private var chunks: [String: Range<Int>] = [:]

    init(_ url: URL) throws {
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard size < 4_000_000_000, let data = try? Data(contentsOf: url, options: .alwaysMapped) else { throw SongError("there is no file at \(url.lastPathComponent).") }
        file = Bytes(data: data)
        guard data.count > 12, try file.word(0, 4) == "RIFF", try file.word(8, 4) == "sfbk" else { throw SongError("this is not a SoundFont.") }
        try look(12..<data.count, 0)
        for part in ["phdr", "pbag", "pgen", "inst", "ibag", "igen", "shdr", "smpl"] where chunks[part] == nil {
            throw SongError("this SoundFont is damaged: its \(part) part is missing.")
        }
    }

    private mutating func look(_ range: Range<Int>, _ deep: Int) throws {
        var at = range.lowerBound
        while at + 8 <= range.upperBound {
            let name = try file.word(at, 4), size = try file.u32(at + 4), body = at + 8, end = min(range.upperBound, body + size)
            if name == "LIST", deep < 2, body + 4 <= end { try look(body + 4..<end, deep + 1) } else if chunks[name] == nil { chunks[name] = body..<end }
            at = body + size + size % 2
        }
    }
    private func rows(_ name: String, _ size: Int) -> Int { chunks[name]!.count / size }
    private func at(_ name: String, _ size: Int, _ row: Int) throws -> Int {
        guard row >= 0, row < rows(name, size) else { throw SongError("this SoundFont is damaged.") }
        return chunks[name]!.lowerBound + row * size
    }

    struct Preset { let name: String, program: Int, bank: Int, row: Int }
    func presets() throws -> [Preset] {
        try (0..<max(0, rows("phdr", 38) - 1)).map { row in
            let at = try at("phdr", 38, row)
            return Preset(name: try file.word(at, 20), program: try file.u16(at + 20), bank: try file.u16(at + 22), row: row)
        }.sorted { ($0.bank, $0.program) < ($1.bank, $1.program) }
    }

    private func choose(_ choice: String) throws -> Preset {
        let all = try presets()
        guard let first = all.first else { throw SongError("this SoundFont has no sounds in it.") }
        if choice.isEmpty { return first }
        let wanted = choice.lowercased()
        if let hit = all.first(where: { $0.name.lowercased() == wanted }) { return hit }
        let numbers = wanted.split(separator: ":").map { Int($0) }
        if numbers.count <= 2, !numbers.contains(nil), let program = numbers.last!,
           let hit = all.first(where: { $0.program == program && $0.bank == (numbers.count == 2 ? numbers[0]! : 0) }) { return hit }
        if let hit = all.first(where: { $0.name.lowercased().contains(wanted) }) { return hit }
        let some = all.prefix(12).map { "\($0.bank == 0 ? "" : "\($0.bank):")\($0.program) \($0.name)" }.joined(separator: ", ")
        throw SongError("there is no sound \"\(choice)\" in it. It has \(all.count): \(some)\(all.count > 12 ? " and more" : "").")
    }

    /// The settings of the zones of one preset or instrument. The first zone counts for all if it does not lead anywhere.
    private func zones(_ bags: String, _ gens: String, _ from: Int, _ to: Int, leads: Int) throws -> [[Int: Int]] {
        var base: [Int: Int] = [:], out: [[Int: Int]] = []
        guard from <= to, to - from < 4096 else { throw SongError("this SoundFont is damaged.") }
        for bag in from..<to {
            let a = try file.u16(at(bags, 4, bag)), b = try file.u16(at(bags, 4, bag + 1))
            var set: [Int: Int] = [:]
            guard a <= b, b - a < 1024 else { throw SongError("this SoundFont is damaged.") }
            for gen in a..<b {
                let row = try at(gens, 4, gen), kind = try file.u16(row)
                set[kind] = kind == 43 || kind == 44 || kind == leads ? try file.u16(row + 2) : try file.i16(row + 2)
                if kind == leads { break }
            }
            if set[leads] == nil { if bag == from { base = set } } else { out.append(base.merging(set) { $1 }) }
        }
        return out
    }

    func instrument(_ choice: String) throws -> SoundBank {
        let preset = try choose(choice), row = try at("phdr", 38, preset.row), next = try at("phdr", 38, preset.row + 1)
        var zones: [Zone] = [], recordings: [[Float]] = [], places: [Int: Int] = [:], total = 0
        let pool = chunks["smpl"]!

        func recording(_ id: Int) throws -> Int {
            if let known = places[id] { return known }
            let header = try at("shdr", 46, id), start = try file.u32(header + 20), end = try file.u32(header + 24)
            guard start < end, pool.lowerBound + end * 2 <= pool.upperBound else { throw SongError("this SoundFont is damaged: a recording is not where it should be.") }
            total += end - start
            guard total <= SoundBank.most else { throw SongError("this instrument is too large: its recordings are longer than nine minutes together.") }
            var sound = [Float](repeating: 0, count: end - start + 1)
            file.data.withUnsafeBytes { raw in
                let from = pool.lowerBound + start * 2
                for i in 0..<(end - start) { sound[i] = Float(Int16(littleEndian: raw.loadUnaligned(fromByteOffset: from + i * 2, as: Int16.self))) / 32768 }
            }
            recordings.append(sound)
            places[id] = recordings.count - 1
            return recordings.count - 1
        }
        func seconds(_ value: Int?) -> Double { value.map { $0 <= -12000 ? 0 : min(60, pow(2, Double($0) / 1200)) } ?? 0 }

        for outer in try self.zones("pbag", "pgen", file.u16(row + 24), file.u16(next + 24), leads: 41) {
            let instrument = outer[41]!, head = try at("inst", 22, instrument), after = try at("inst", 22, instrument + 1)
            for inner in try self.zones("ibag", "igen", file.u16(head + 20), file.u16(after + 20), leads: 53) {
                let id = inner[53]!, header = try at("shdr", 46, id), kind = try file.u16(header + 44)
                if kind & 0x8000 != 0 { continue } // a recording that was in the ROM of a sound card
                func sum(_ gen: Int) -> Int? { inner[gen] == nil && outer[gen] == nil ? nil : (inner[gen] ?? 0) + (outer[gen] ?? 0) }
                func time(_ gen: Int) -> Double { seconds((inner[gen] ?? -12000) + (outer[gen] ?? 0)) }
                func both(_ gen: Int) -> (Int, Int) {
                    let a = inner[gen] ?? 0x7f00, b = outer[gen] ?? 0x7f00
                    return (max(a & 255, b & 255), min(a >> 8, b >> 8))
                }
                var zone = Zone()
                (zone.low, zone.high) = both(43)
                (zone.soft, zone.loud) = both(44)
                zone.soft = max(1, zone.soft)
                guard zone.low <= zone.high, zone.soft <= zone.loud else { continue }
                let start = try file.u32(header + 20), end = try file.u32(header + 24)
                zone.left = try recording(id)
                zone.right = zone.left
                zone.rate = Double(max(400, min(192_000, try file.u32(header + 36))))
                let written = try file.u8(header + 40), off = Int(Int8(truncatingIfNeeded: try file.u8(header + 41)))
                zone.root = inner[58].flatMap { $0 >= 0 && $0 < 128 ? $0 : nil } ?? (written < 128 ? written : 60)
                zone.cents = Double(off + (sum(52) ?? 0) + 100 * (sum(51) ?? 0))
                zone.track = Double((inner[56] ?? 100) + (outer[56] ?? 0))
                zone.gain = pow(10, -Double(max(0, sum(48) ?? 0)) * 0.4 / 200)
                zone.pan = max(-1, min(1, Double(sum(17) ?? 0) / 500))
                if kind == 2 || kind == 4, abs(zone.pan) < 0.01 { zone.pan = kind == 4 ? -1 : 1 }
                (zone.hold, zone.attack) = (time(35), time(34))
                zone.decay = time(36)
                zone.sustain = pow(10, -Double(max(0, min(1440, sum(37) ?? 0))) / 200)
                if zone.decay == 0, zone.sustain < 1 { zone.decay = 0.001 }
                zone.release = max(0.01, min(8, time(38)))
                switch (inner[54] ?? 0) & 3 { case 1: zone.loop = 1; case 3: zone.loop = 2; default: zone.loop = 0 }
                zone.start = try file.u32(header + 28) - start + (inner[2] ?? 0) + 32768 * (inner[45] ?? 0)
                zone.end = try file.u32(header + 32) - start + (inner[3] ?? 0) + 32768 * (inner[50] ?? 0)
                if zone.start < 0 || zone.end > end - start || zone.end < zone.start + 2 { (zone.loop, zone.start, zone.end) = (0, 0, 0) }
                zones.append(zone)
            }
        }
        guard !zones.isEmpty else { throw SongError("the sound \"\(preset.name)\" has no recordings.") }
        return SoundBank(zones: zones, recordings: recordings, name: preset.name)
    }
}

/// A .sfz file: a text that says which sound files make an instrument.
enum SFZ {
    static func note(_ word: String) -> Int? {
        if let number = Int(word) { return (-1...127).contains(number) ? number : nil }
        guard let hit = word.lowercased().wholeMatch(of: #/([a-g])([#b♯♭]?)(-?\d)/#), let octave = Int(hit.3) else { return nil }
        let step = ["c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11][String(hit.1)]!
        let sign = hit.2 == "#" || hit.2 == "♯" ? 1 : hit.2.isEmpty ? 0 : -1
        let number = (octave + 1) * 12 + step + sign
        return (0...127).contains(number) ? number : nil
    }

    /// The rate of a WAV file, and the part of it that is marked to go round. Other files count as having none.
    static func loop(in url: URL) -> (rate: Double, start: Double, end: Double) {
        var out = (rate: SampleShelf.rate(of: url), start: 0.0, end: 0.0)
        guard let data = try? Data(contentsOf: url, options: .mappedIfSafe) else { return out }
        let file = Bytes(data: data)
        guard (try? file.word(0, 4)) == "RIFF", (try? file.word(8, 4)) == "WAVE" else { return out }
        var at = 12
        while at + 8 <= data.count, let name = try? file.word(at, 4), let size = try? file.u32(at + 4) {
            if name == "smpl", (try? file.u32(at + 8 + 28)) ?? 0 > 0, let from = try? file.u32(at + 8 + 44), let to = try? file.u32(at + 8 + 48) { (out.start, out.end) = (Double(from), Double(to)) }
            at += 8 + size + size % 2
        }
        return out
    }

    static func read(_ url: URL, open: (URL) throws -> Wave, allowed: (URL) -> Bool) throws -> SoundBank {
        guard let data = try? Data(contentsOf: url) else { throw SongError("there is no file at \(url.lastPathComponent).") }
        guard data.count < 4_000_000 else { throw SongError("this SFZ file is too large.") }
        var text = String(decoding: data, as: UTF8.self).replacing(#/\/\*[\s\S]*?\*\//#, with: " ").replacing(#/\/\/[^\r\n]*/#, with: " ")
        // names that the file gives to pieces of text
        var names: [String: String] = [:]
        for hit in text.matches(of: #/#define\s+(\$\w+)\s+(\S+)/#).prefix(200) { names[String(hit.1)] = String(hit.2) }
        text = text.replacing(#/#define\s+\$\w+\s+\S+/#, with: " ")
        for name in names.keys.sorted(by: { $0.count > $1.count }) { text = text.replacing(name, with: names[name]!) }
        guard text.count < 8_000_000 else { throw SongError("this SFZ file is too large.") }

        let folder = url.deletingLastPathComponent()
        var levels: [String: [String: String]] = [:], zones: [Zone] = [], recordings: [[Float]] = [], places: [String: (Int, Int)] = [:], total = 0
        var loops: [String: (rate: Double, start: Double, end: Double)] = [:]
        func region(_ own: [String: String]) throws {
            var set = levels["control"] ?? [:]
            for level in ["global", "master", "group"] { set.merge(levels[level] ?? [:]) { $1 } }
            set.merge(own) { $1 }
            func number(_ key: String, _ usual: Double) -> Double { set[key].flatMap { Double($0) }.flatMap { $0.isFinite ? $0 : nil } ?? usual }
            guard let sample = set["sample"], !sample.hasPrefix("*"), (set["trigger"] ?? "attack") == "attack" || set["trigger"] == "first" else { return }
            // of recordings that take turns only the first is used
            guard number("seq_position", 1) == 1, number("lorand", 0) == 0 else { return }
            var zone = Zone(), key = set["key"].flatMap(note)
            if key == -1 { key = nil }
            zone.low = max(0, set["lokey"].flatMap(note) ?? key ?? 0)
            zone.high = set["hikey"].flatMap(note) ?? key ?? 127
            if zone.high < 0 { return }
            zone.root = set["pitch_keycenter"].flatMap(note) ?? key ?? 60
            zone.soft = max(1, Int(number("lovel", 1)))
            zone.loud = min(127, Int(number("hivel", 127)))
            guard zone.low <= zone.high, zone.soft <= zone.loud else { return }
            let path = ((set["default_path"] ?? "") + sample).replacingOccurrences(of: "\\", with: "/")
            if places[path] == nil {
                let file = (path.hasPrefix("/") ? URL(filePath: path) : folder.appending(path: path)).real
                guard allowed(file) else { throw SongError("\(path) is outside the songs folder.") }
                guard FileManager.default.fileExists(atPath: file.path) else { throw SongError("it needs \(path), and there is no such file.") }
                let wave = try open(file)
                loops[path] = loop(in: file)
                total += wave.left.count * (wave.left == wave.right ? 1 : 2)
                guard total <= SoundBank.most else { throw SongError("this instrument is too large: its recordings are longer than nine minutes together.") }
                recordings.append(wave.left + [0])
                if wave.left == wave.right { places[path] = (recordings.count - 1, recordings.count - 1) } else {
                    recordings.append(wave.right + [0])
                    places[path] = (recordings.count - 2, recordings.count - 1)
                }
            }
            (zone.left, zone.right) = places[path]!
            zone.cents = number("tune", number("pitch", 0)) + 100 * number("transpose", 0)
            zone.track = max(-1200, min(1200, number("pitch_keytrack", 100)))
            zone.gain = pow(10, max(-144, min(12, number("volume", 0))) / 20)
            zone.pan = max(-1, min(1, number("pan", 0) / 100))
            zone.hold = max(0, min(60, number("ampeg_hold", 0)))
            zone.attack = max(0, min(60, number("ampeg_attack", 0)))
            zone.decay = max(0, min(60, number("ampeg_decay", 0)))
            zone.sustain = max(0, min(1, number("ampeg_sustain", 100) / 100))
            zone.release = max(0.01, min(8, number("ampeg_release", 0.05)))
            // files are turned into 44100 numbers a second, and places in them move along
            let own = loops[path] ?? (rate: 44100, start: 0, end: 0), by = 44100 / own.rate, count = recordings[zone.left].count - 1
            let mode = set["loop_mode"] ?? set["loopmode"] ?? (own.end > own.start ? "loop_continuous" : "no_loop")
            func place(_ a: String, _ b: String, _ usual: Double) -> Double { max(0, min(1e9, number(a, number(b, usual)))) * by }
            let start = Int(place("loop_start", "loopstart", own.start).rounded()), end = min(count, Int((place("loop_end", "loopend", own.end) + by).rounded()))
            if mode == "loop_continuous" || mode == "loop_sustain", start + 2 < end { (zone.loop, zone.start, zone.end) = (mode == "loop_sustain" ? 2 : 1, start, end) }
            zones.append(zone)
            guard zones.count <= 4096 else { throw SongError("this SFZ file has too many parts.") }
        }

        var level = "", own: [String: String] = [:]
        func close() throws {
            if level == "region" { try region(own) } else if !level.isEmpty {
                levels[level] = own
                if level == "global" { levels["master"] = nil }
                if level != "group" && level != "control" { levels["group"] = nil }
            }
            own = [:]
        }
        // <name>, or word=value, where a value goes on until the next word= because file names can have spaces
        for hit in text.matches(of: #/<(\w+)>|([A-Za-z_]\w*)=(.*?)(?=\s+[A-Za-z_]\w*=|\s*<\w+>|\s*[\r\n]|\s*$)/#) {
            if let name = hit.1 { try close(); level = String(name) } else if let word = hit.2, let value = hit.3 { own[String(word)] = value.trimmingCharacters(in: .whitespaces) }
        }
        try close()
        guard !zones.isEmpty else { throw SongError("this SFZ file names no sounds that can be played.") }
        return SoundBank(zones: zones, recordings: recordings, name: url.deletingPathExtension().lastPathComponent)
    }
}
