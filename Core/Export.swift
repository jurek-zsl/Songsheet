import AVFoundation

/// Writes a wav file piece by piece, sixteen bits, two sides.
final class WavWriter {
    let url: URL
    private(set) var frames = 0
    private let file: FileHandle

    init(_ url: URL) throws {
        self.url = url
        guard FileManager.default.createFile(atPath: url.path, contents: nil) else { throw SongError("The file could not be made.") }
        file = try FileHandle(forWritingTo: url)
        try file.write(contentsOf: Self.head(0))
    }

    /// Rounds exactly as the JavaScript engine does.
    static func bytes(_ left: [Float], _ right: [Float]) -> Data {
        var out = [Int16](repeating: 0, count: left.count * 2)
        for i in 0..<left.count {
            out[2 * i] = Int16((Double(min(1, max(-1, left[i]))) * 32767 + 0.5).rounded(.down))
            out[2 * i + 1] = Int16((Double(min(1, max(-1, right[i]))) * 32767 + 0.5).rounded(.down))
        }
        return out.withUnsafeBytes { Data($0) }
    }
    func add(_ left: [Float], _ right: [Float]) throws {
        try file.write(contentsOf: Self.bytes(left, right))
        frames += left.count
    }
    func silence(until total: Int) throws {
        while frames < total {
            let n = min(total - frames, 1 << 18)
            try file.write(contentsOf: Data(count: n * 4))
            frames += n
        }
    }
    /// `looped` marks the whole file as one loop, for samplers, game engines and music programs.
    func close(looped: Bool = false) throws {
        guard frames * 4 < Int(UInt32.max) - 128 else { throw SongError("This song is too long for a wav file.") }
        let marks = looped ? Self.loop(frames) : Data()
        try file.write(contentsOf: marks)
        try file.seek(toOffset: 0)
        try file.write(contentsOf: Self.head(frames * 4, and: marks.count))
        try file.synchronize()
        try file.close()
        // a file that did not fit on the disk must never look finished
        guard (try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? Int == 44 + frames * 4 + marks.count else { throw Exporter.full }
    }
    private static func head(_ size: Int, and more: Int = 0) -> Data {
        var data = Data()
        func word(_ s: String) { data.append(contentsOf: s.utf8) }
        func number<N: FixedWidthInteger>(_ n: N) { withUnsafeBytes(of: n.littleEndian) { data.append(contentsOf: $0) } }
        word("RIFF"); number(UInt32(truncatingIfNeeded: 36 + size + more)); word("WAVEfmt ")
        number(UInt32(16)); number(UInt16(1)); number(UInt16(2)); number(UInt32(44100)); number(UInt32(44100 * 4)); number(UInt16(4)); number(UInt16(16))
        word("data"); number(UInt32(truncatingIfNeeded: size))
        return data
    }
    /// The "smpl" piece of a wav file, with one loop from the first sample to the last.
    private static func loop(_ frames: Int) -> Data {
        var data = Data("smpl".utf8)
        // its size; maker, product, nanoseconds of a sample, note (C4), its fraction, two for film, how many loops, nothing more; then the loop:
        // number, forward, first sample, last sample, fraction, and 0 for without end
        for n in [60, 0, 0, 22676, 60, 0, 0, 0, 1, 0, 0, 0, 0, max(0, frames - 1), 0, 0] {
            withUnsafeBytes(of: UInt32(n).littleEndian) { data.append(contentsOf: $0) }
        }
        return data
    }
}

/// Saves songs as sound files.
public enum Exporter {
    public enum Kind: String, CaseIterable, Sendable {
        /// `loop` is a wav file of one round, of the song or of one part, that goes round and round without a seam.
        case m4a, wav, loop, tracks, mid, musicxml
        public var ending: String {
            switch self {
            case .tracks: ""
            case .loop: "wav"
            default: rawValue
            }
        }
        /// The kind that a file name asks for. A wav is the whole song, not a loop.
        public init?(ending: String) {
            guard let kind = Self.allCases.first(where: { $0 != .loop && $0.ending == ending.lowercased() }) else { return nil }
            self = kind
        }
        /// Notes instead of sound.
        public var isNotes: Bool { self == .mid || self == .musicxml }
    }
    static let full = SongError("There is not enough room on the disk.")

    /// Makes the files beside the target and moves them there when they are complete, so a half-made file is never left behind.
    /// `target` is a file, or a folder for `.tracks`. Without `replacing` a free name is chosen. Returns where it was saved.
    @discardableResult
    public static func save(
        _ text: String, materials: Materials = .init(), as kind: Kind, to target: URL, replacing: Bool = false, place: Int? = nil,
        progress: (Double) -> Void = { _ in }, cancelled: () -> Bool = { false }
    ) throws -> URL {
        let files = FileManager.default, report = try Reader.shared.read(text)
        guard report.events > 0 else { throw SongError("There is no music in this song yet.") }
        try files.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
        try checkRoom(for: report, kind: kind, at: target.deletingLastPathComponent())
        let room = try files.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: target, create: true)
        defer { try? files.removeItem(at: room) }
        if kind.isNotes {
            let made = room.appending(path: "song." + kind.ending)
            let data = try kind == .mid ? Exchange.midi(text, materials: materials) : Exchange.sheet(text, materials: materials, title: target.deletingPathExtension().lastPathComponent)
            do { try data.write(to: made) } catch let error as NSError where isFull(error) { throw full }
            progress(1)
            return try move(made, to: target, replacing: replacing)
        }
        do {
            let render = try Render(text, materials: materials, place: place, stems: kind == .tracks, looped: kind == .loop)
            let made = room.appending(path: "song" + (kind.ending.isEmpty ? "" : "." + kind.ending))
            var done = 0
            func each(_ body: (Render.Bar) throws -> Void) throws {
                while let bar = try render.next() {
                    if cancelled() { throw CancellationError() }
                    try body(bar)
                    done += 1
                    progress(min(1, Double(done) / Double(render.bars)))
                }
            }
            switch kind {
            case .wav, .loop:
                let writer = try WavWriter(made)
                try each { try writer.add($0.left, $0.right) }
                try writer.close(looped: kind == .loop)
            case .m4a:
                try saveM4A(made, each)
            case .mid, .musicxml: break
            case .tracks:
                try files.createDirectory(at: made, withIntermediateDirectories: false)
                try saveTracks(made, report, each)
            }
            return try move(made, to: target, replacing: replacing)
        } catch let error as NSError where isFull(error) { throw full }
    }

    private static func isFull(_ error: NSError) -> Bool {
        if (error.domain == NSPOSIXErrorDomain && error.code == Int(ENOSPC)) || (error.domain == NSCocoaErrorDomain && error.code == NSFileWriteOutOfSpaceError) { return true }
        return (error.userInfo[NSUnderlyingErrorKey] as? NSError).map(isFull) ?? false
    }

    private static func checkRoom(for report: Report, kind: Kind, at folder: URL) throws {
        let one = (report.seconds + 10) * soundRate * 4
        let need = switch kind {
        case .m4a: (report.seconds + 10) * 40000
        case .wav, .loop: one
        case .mid, .musicxml: 1e7
        case .tracks: one * Double(1 + Set(report.sections.flatMap(\.tracks)).count)
        }
        if let left = try? folder.resourceValues(forKeys: [.volumeAvailableCapacityKey]).volumeAvailableCapacity, Double(left) < need { throw full }
    }

    private static func saveM4A(_ url: URL, _ each: ((Render.Bar) throws -> Void) throws -> Void) throws {
        var total = 0
        do {
            let file = try AVAudioFile(
                forWriting: url,
                settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: soundRate, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 256_000],
                commonFormat: .pcmFormatFloat32, interleaved: false)
            try each { bar in
                try file.write(from: PCM.buffer(bar.left, bar.right))
                total += bar.left.count
            }
        }
        // the file is finished when it is let go, and that cannot tell whether it fitted; so look
        guard let saved = try? AVAudioFile(forReading: url), saved.length >= total else { throw full }
        let end = PCM.format, tail = AVAudioPCMBuffer(pcmFormat: end, frameCapacity: 1024)!
        saved.framePosition = max(0, saved.length - 1024)
        guard (try? saved.read(into: tail)) != nil else { throw full }
    }

    private static func saveTracks(_ folder: URL, _ report: Report, _ each: ((Render.Bar) throws -> Void) throws -> Void) throws {
        let everything = try WavWriter(folder.appending(path: "everything.wav"))
        var tracks: [String: WavWriter] = [:], used: Set<String> = ["everything"]
        try each { bar in
            for stem in bar.stems {
                if tracks[stem.name] == nil {
                    var name = stemName(stem.name, report), n = 2
                    while used.contains(name.lowercased()) { name = stemName(stem.name, report) + " (\(n))"; n += 1 }
                    used.insert(name.lowercased())
                    tracks[stem.name] = try WavWriter(folder.appending(path: name + ".wav"))
                }
                try tracks[stem.name]!.silence(until: everything.frames)
                try tracks[stem.name]!.add(stem.left, stem.right)
            }
            try everything.add(bar.left, bar.right)
        }
        for track in tracks.values {
            try track.silence(until: everything.frames)
            try track.close()
        }
        try everything.close()
    }

    /// "0/drumskick/1" is the first kick track of the first part.
    static func stemName(_ key: String, _ report: Report) -> String {
        let bits = key.split(separator: "/").map(String.init)
        guard bits.count == 3, let section = Int(bits[0]), report.sections.indices.contains(section) else { return key.replacing("/", with: " ") }
        let part = report.sections[section].name.filter { $0.isLetter || $0.isNumber || " _-".contains($0) }.trimmingCharacters(in: .whitespaces)
        let sound = bits[1].hasPrefix("drums") && bits[1] != "drums" ? String(bits[1].dropFirst(5)) : bits[1]
        return (part.isEmpty ? "song" : part) + " - " + sound + (bits[2] == "1" ? "" : " " + bits[2])
    }

    static func move(_ made: URL, to target: URL, replacing: Bool) throws -> URL {
        let files = FileManager.default
        if replacing, files.fileExists(atPath: target.path) {
            return try files.replaceItemAt(target, withItemAt: made) ?? target
        }
        var free = target, n = 2
        while files.fileExists(atPath: free.path) {
            free = target.deletingLastPathComponent().appending(path: target.deletingPathExtension().lastPathComponent + " \(n)" + (target.pathExtension.isEmpty ? "" : "." + target.pathExtension))
            n += 1
        }
        try files.moveItem(at: made, to: free)
        return free
    }
}

enum PCM {
    static let format = AVAudioFormat(standardFormatWithSampleRate: soundRate, channels: 2)!

    static func buffer(_ left: [Float], _ right: [Float]) -> AVAudioPCMBuffer {
        let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(max(1, left.count)))!
        buffer.frameLength = AVAudioFrameCount(left.count)
        left.withUnsafeBufferPointer { buffer.floatChannelData![0].update(from: $0.baseAddress!, count: left.count) }
        right.withUnsafeBufferPointer { buffer.floatChannelData![1].update(from: $0.baseAddress!, count: right.count) }
        return buffer
    }
}
