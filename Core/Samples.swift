import AVFoundation

/// A sound file in memory: two sides, 44100 numbers a second.
public struct Wave: Sendable {
    public let left: [Float]
    public let right: [Float]
}

/// Everything a song needs from other files.
public struct Materials: Sendable {
    /// Recordings, by their name in the song.
    public var waves: [String: Wave] = [:]
    /// SoundFont and SFZ instruments, by their name in the song.
    public var banks: [String: SoundBank] = [:]
    /// What is in the Scala files, by the path that the song gives.
    public var scales: [String: String] = [:]
    public init() {}
}

/// Opens the files that a song names, and remembers the sounds.
public final class SampleShelf: @unchecked Sendable {
    /// Where sound files may be read from.
    public enum Reach: Sendable {
        case anywhere
        /// Only below these folders. Used for songs that come in over MCP.
        case inside([URL])
    }
    public static let longest = 600.0

    private let lock = NSLock()
    private var kept: [String: (changed: Date, wave: Wave)] = [:]
    private var banks: [String: (changed: Date, bank: SoundBank)] = [:]

    public init() {}

    /// Relative names are looked up beside the song.
    public func open(_ report: Report, beside folder: URL?, reach: Reach = .anywhere) -> (materials: Materials, missing: [String: String]) {
        var all = Materials(), missing: [String: String] = [:]
        for (name, path) in report.samples {
            do {
                if let (file, choice) = SoundBank.split(path) {
                    all.banks[name] = try bank(find(file, beside: folder, reach: reach), file, choice, reach)
                } else { all.waves[name] = try wave(find(path, beside: folder, reach: reach), path) }
            } catch {
                missing[name] = "The sound file for \"\(name)\" could not be opened: \(error.localizedDescription)"
            }
        }
        for (name, path) in report.files {
            do {
                let url = try find(path, beside: folder, reach: reach)
                guard (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0) ?? 0 < 1_000_000, let data = try? Data(contentsOf: url) else {
                    throw SongError("there is no file at \(path).")
                }
                let text = String(data: data, encoding: .utf8) ?? String(decoding: data, as: UTF8.self)
                guard Reader.shared.isScala(text) else { throw SongError("this is not a Scala file that can be read.") }
                all.scales[path] = text
            } catch { missing["scale " + name] = "The file for the scale \"\(name)\" could not be opened: \(error.localizedDescription)" }
        }
        return (all, missing)
    }

    private func find(_ path: String, beside folder: URL?, reach: Reach) throws -> URL {
        let expanded = (path as NSString).expandingTildeInPath
        guard expanded.hasPrefix("/") || folder != nil else {
            throw SongError("save the song first, or write the whole path, such as ~/Music/loop.wav.")
        }
        let url = (expanded.hasPrefix("/") ? URL(filePath: expanded) : folder!.appending(path: expanded)).real
        if case .inside(let folders) = reach, !folders.contains(where: { url.isInside($0) }) {
            throw SongError("\(path) is outside the songs folder.")
        }
        return url
    }

    private func wave(_ url: URL, _ path: String) throws -> Wave {
        guard let changed = (try? FileManager.default.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date else {
            throw SongError("there is no file at \(path).")
        }
        lock.lock()
        defer { lock.unlock() }
        if let hit = kept[url.path], hit.changed == changed { return hit.wave }
        let wave = try Self.read(url)
        kept[url.path] = (changed, wave)
        return wave
    }

    private func bank(_ url: URL, _ path: String, _ choice: String, _ reach: Reach) throws -> SoundBank {
        guard let changed = (try? FileManager.default.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date else {
            throw SongError("there is no file at \(path).")
        }
        lock.lock()
        defer { lock.unlock() }
        let key = url.path + "\n" + choice
        if let hit = banks[key], hit.changed == changed { return hit.bank }
        let bank = try SoundBank.read(url, choice, open: Self.read) { file in
            if case .inside(let folders) = reach { return folders.contains { file.isInside($0) } }
            return true
        }
        if banks.count > 7 { banks = [:] }
        banks[key] = (changed, bank)
        return bank
    }

    static func rate(of url: URL) -> Double {
        guard let file = try? AVAudioFile(forReading: url) else { return 44100 }
        return max(1000, file.fileFormat.sampleRate)
    }

    /// Through sixteen bits, as the plugin did, so that songs with recordings sound the same.
    static func read(_ url: URL) throws -> Wave {
        var opened: ExtAudioFileRef?
        guard ExtAudioFileOpenURL(url as CFURL, &opened) == noErr, let file = opened else { throw SongError("this is not a sound file macOS can read.") }
        defer { ExtAudioFileDispose(file) }
        var format = AudioStreamBasicDescription(
            mSampleRate: 44100, mFormatID: kAudioFormatLinearPCM, mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked,
            mBytesPerPacket: 4, mFramesPerPacket: 1, mBytesPerFrame: 4, mChannelsPerFrame: 2, mBitsPerChannel: 16, mReserved: 0)
        guard ExtAudioFileSetProperty(file, kExtAudioFileProperty_ClientDataFormat, UInt32(MemoryLayout.size(ofValue: format)), &format) == noErr else {
            throw SongError("this kind of sound file cannot be used.")
        }
        var left: [Float] = [], right: [Float] = [], chunk = [Int16](repeating: 0, count: 2 * 32768)
        while true {
            var frames: UInt32 = 32768
            let status = chunk.withUnsafeMutableBytes { bytes in
                var list = AudioBufferList(mNumberBuffers: 1, mBuffers: AudioBuffer(mNumberChannels: 2, mDataByteSize: UInt32(bytes.count), mData: bytes.baseAddress))
                return ExtAudioFileRead(file, &frames, &list)
            }
            guard status == noErr else { throw SongError("this sound file is damaged.") }
            if frames == 0 { break }
            for i in 0..<Int(frames) {
                left.append(Float(chunk[2 * i]) / 32768)
                right.append(Float(chunk[2 * i + 1]) / 32768)
            }
            if Double(left.count) > longest * 44100 { throw SongError("sound files can be ten minutes long at most.") }
        }
        guard !left.isEmpty else { throw SongError("this sound file is empty.") }
        return Wave(left: left, right: right)
    }
}

public extension URL {
    /// The real place of a file, also of one that is not there yet: links in the folders above it are followed too.
    /// Links that go round in a circle lead to "/", which is inside nothing.
    var real: URL { Self.follow(standardizedFileURL, 0) }

    private static func follow(_ url: URL, _ links: Int) -> URL {
        if let path = realpath(url.path, nil) {
            defer { free(path) }
            return URL(filePath: String(cString: path))
        }
        guard url.path != "/", links < 40 else { return URL(filePath: "/") }
        let folder = follow(url.deletingLastPathComponent(), links), here = folder.appending(path: url.lastPathComponent)
        guard let target = try? FileManager.default.destinationOfSymbolicLink(atPath: here.path) else { return here }
        return follow((target.hasPrefix("/") ? URL(filePath: target) : folder.appending(path: target)).standardizedFileURL, links + 1)
    }
    /// Whether this file is below a folder, after following links in both.
    func isInside(_ folder: URL) -> Bool {
        let mine = real.pathComponents, theirs = folder.real.pathComponents
        return mine.count > theirs.count && Array(mine.prefix(theirs.count)) == theirs
    }
}
