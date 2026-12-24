import AVFoundation

/// Records the microphone into a file, and remembers when the first sound came, so that a take can start together with the song.
public final class Recorder: @unchecked Sendable {
    public let file: URL
    private let lock = NSLock()
    private var engine: AVAudioEngine?
    private var out: AVAudioFile?
    private var began: UInt64?
    private var late = 0.0
    private var peak: Float = 0
    private var frames: AVAudioFramePosition = 0
    private var rate = 44100.0
    private var trouble: String?

    public static let longest = SampleShelf.longest

    public init(to file: URL) { self.file = file }

    /// For tests: a sound file that stands in for the microphone, so that nobody's room is recorded.
    private static var stand: URL? {
        ProcessInfo.processInfo.environment["SONGSHEET_MICROPHONE"].flatMap { $0.isEmpty ? nil : URL(filePath: $0) }
    }
    private var feeder: DispatchSourceTimer?

    /// Asks macOS, which asks the user the first time.
    public static func allowed() async -> Bool {
        if stand != nil { return true }
        return switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: true
        case .notDetermined: await AVCaptureDevice.requestAccess(for: .audio)
        default: false
        }
    }

    public func start() throws {
        if let stand = Self.stand { return try pretend(stand) }
        let engine = AVAudioEngine(), input = engine.inputNode, format = input.outputFormat(forBus: 0)
        guard format.channelCount > 0, format.sampleRate > 0 else { throw SongError("This Mac has no microphone right now.") }
        try open(format)
        lock.withLock { late = max(0, min(1, input.presentationLatency)) }
        input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, when in
            self?.take(buffer, at: when.isHostTimeValid ? when.hostTime : mach_absolute_time())
        }
        engine.prepare()
        do { try engine.start() } catch {
            input.removeTap(onBus: 0)
            lock.withLock { out = nil }
            try? FileManager.default.removeItem(at: file)
            throw SongError("The microphone could not be opened. \(error.localizedDescription)")
        }
        self.engine = engine
    }

    private func pretend(_ url: URL) throws {
        let source = try AVAudioFile(forReading: url), format = source.processingFormat
        try open(format)
        let start = mach_absolute_time(), timer = DispatchSource.makeTimerSource(queue: DispatchQueue(label: "songsheet.microphone"))
        timer.schedule(deadline: .now(), repeating: .milliseconds(10))
        timer.setEventHandler { [weak self] in
            let due = Int64(AVAudioTime.seconds(forHostTime: mach_absolute_time() - start) * format.sampleRate)
            while source.framePosition + 1024 <= min(due, source.length) {
                let at = start + AVAudioTime.hostTime(forSeconds: Double(source.framePosition) / format.sampleRate)
                guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 1024), (try? source.read(into: buffer, frameCount: 1024)) != nil, buffer.frameLength > 0 else { return }
                self?.take(buffer, at: at)
            }
        }
        timer.resume()
        feeder = timer
    }

    /// Makes the file: wav, 24 bits, one or two sides, at the microphone's own rate.
    func open(_ format: AVAudioFormat) throws {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        guard !FileManager.default.fileExists(atPath: file.path) else { throw SongError("\(file.lastPathComponent) is there already.") }
        let settings: [String: Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: format.sampleRate, AVNumberOfChannelsKey: min(2, format.channelCount),
            AVLinearPCMBitDepthKey: 24, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false,
        ]
        let made = try AVAudioFile(forWriting: file, settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false)
        lock.withLock { (out, rate) = (made, format.sampleRate) }
    }

    /// One piece of sound, and when it was heard by the microphone.
    func take(_ buffer: AVAudioPCMBuffer, at host: UInt64) {
        lock.withLock {
            guard let out, trouble == nil, let source = buffer.floatChannelData else { return }
            if Double(frames) / rate >= Self.longest { return }
            if began == nil { began = host }
            var part = buffer
            if buffer.format.channelCount != out.processingFormat.channelCount || buffer.format.isInterleaved {
                // microphones with many sides: the first two
                guard let less = AVAudioPCMBuffer(pcmFormat: out.processingFormat, frameCapacity: buffer.frameLength) else { return }
                less.frameLength = buffer.frameLength
                for side in 0..<Int(out.processingFormat.channelCount) {
                    let step = buffer.stride, from = buffer.format.isInterleaved ? source[0] + side : source[min(side, Int(buffer.format.channelCount) - 1)]
                    for i in 0..<Int(buffer.frameLength) { less.floatChannelData![side][i] = from[i * step] }
                }
                part = less
            }
            for i in 0..<Int(part.frameLength) { peak = max(peak, abs(part.floatChannelData![0][i])) }
            do { try out.write(from: part) } catch { trouble = error.localizedDescription }
            frames += AVAudioFramePosition(part.frameLength)
        }
    }

    /// The loudest place since the last question, and how many seconds there are.
    public func look() -> (peak: Float, seconds: Double, trouble: String?) {
        lock.withLock {
            defer { peak = 0 }
            return (peak, Double(frames) / rate, trouble)
        }
    }

    /// Closes the file. The answer is where in it something that was heard at a moment stands, in seconds: before 0 if that was earlier.
    public func stop(heard moment: UInt64?) -> Double {
        feeder?.cancel()
        feeder = nil
        engine?.inputNode.removeTap(onBus: 0)
        engine?.stop()
        engine = nil
        return lock.withLock {
            out = nil  // writes what is left, and closes
            guard let moment, let began else { return 0 }
            let gap = moment >= began ? AVAudioTime.seconds(forHostTime: moment - began) : -AVAudioTime.seconds(forHostTime: began - moment)
            return gap + late
        }
    }
}
