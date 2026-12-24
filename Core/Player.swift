import AVFoundation
import JavaScriptCore

/// Plays a song live. The engine makes bars a little ahead of the music, and a changed song joins in at the next bar that
/// is not made yet. When the sound output changes, playing goes on there from the same place.
public final class Player: @unchecked Sendable {
    public struct Light: Sendable {
        public let range: NSRange
        public let from: Double
        public let to: Double
    }
    /// A bar that was handed to the sound system.
    public struct Bar: Sendable {
        public let number: Int
        /// When it sounds, counted in samples since playing began.
        public let at: Int
        public let frames: Int
        /// Which version of the song it was made from.
        public let version: Int
        public let section: Int
        public let bar: Int
        public let bars: Int
        public let place: Int
        public let name: String
        public let peaks: [String: Double]
        public let lights: [Light]
    }
    /// What sounds now, and how far that bar is, from 0 to 1.
    public struct Moment: Sendable {
        public let bar: Bar
        public let through: Double
    }
    public struct Song: Sendable {
        public var text: String
        public var materials: Materials
        public var version: Int
        /// The one place of the play line that goes round and round.
        public var loop: Int?
        public init(text: String, materials: Materials = .init(), version: Int = 0, loop: Int? = nil) {
            (self.text, self.materials, self.version, self.loop) = (text, materials, version, loop)
        }
    }

    /// Called on a thread of the player's own when playing ends by itself.
    public var failed: (@Sendable (String) -> Void)?
    /// For tests: everything the player node puts out, before the volume.
    public var probe: (@Sendable (AVAudioPCMBuffer, AVAudioTime) -> Void)?
    /// For tests: what was made, in order.
    public var made: (@Sendable (_ left: [Float], _ right: [Float], _ at: Int) -> Void)?
    public let silent: Bool

    private let queue = DispatchQueue(label: "songsheet.player", qos: .userInteractive)
    private let lock = NSLock()

    // these belong to the queue
    private var script: Script?
    private var live: JSValue?
    private var engine: AVAudioEngine?
    private var node: AVAudioPlayerNode?
    private var watcher: NSObjectProtocol?
    private var timer: DispatchSourceTimer?
    private var activity: NSObjectProtocol?
    private var ready: [(bar: Bar, buffer: AVAudioPCMBuffer)] = []
    private var origin = 0  // where the node's own clock began
    private var end = 0
    private var count = 0
    private var slowest = 0.12
    private var more = true  // notes of the coming bar to prepare
    private var retry = Date.distantPast

    // these are read from anywhere, behind the lock
    private var playing = false
    private var heard: [Bar] = []
    private var anchor: (sample: Int, host: UInt64)?
    private var latency = 0.0
    private var numbers = Counts()
    /// How it went, for tests.
    public struct Counts: Sendable {
        public var bars = 0
        public var gaps = 0
        /// The bar that came too late.
        public var lastGap: Int?
        public var restarts = 0
        /// Without the first, which nobody waits for in the middle of the music.
        public var slowestBar = 0.0
    }

    public init(silent: Bool = ProcessInfo.processInfo.environment["SONGSHEET_SILENT"] == "1") { self.silent = silent }

    public var isPlaying: Bool { lock.withLock { playing } }
    public var counts: Counts { lock.withLock { numbers } }

    // MARK: from outside

    public func play(_ song: Song, from place: Int = 0) {
        lock.withLock { playing = true; heard = []; anchor = nil; numbers = Counts() }
        queue.async { [self] in
            shut(fading: true)
            do {
                let script = try Script(files: ["tables", "reader", "instruments", "sound", "session"], root: "Studio")
                self.script = script
                live = try script.call(script.root, "Live")
                (origin, end, count, slowest, ready) = (0, 0, 0, 0.12, [])
                try give(song, jump: place)
                activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical], reason: "Playing a song")
                try fill()
                guard open() else { throw SongError("This Mac has no sound output right now.") }
                let timer = DispatchSource.makeTimerSource(flags: .strict, queue: queue)
                timer.schedule(deadline: .now(), repeating: .milliseconds(25), leeway: .milliseconds(5))
                timer.setEventHandler { [weak self] in self?.tick() }
                timer.resume()
                self.timer = timer
            } catch { fail(error) }
        }
    }

    /// Takes a changed song. With `jump` it goes to that place in the play line at the next bar.
    public func change(_ song: Song, jump: Int? = nil) {
        queue.async { [self] in
            guard live != nil else { return }
            do { try give(song, jump: jump) } catch { fail(error) }
        }
    }

    public func stop() {
        lock.withLock { playing = false; heard = [] }
        queue.async { [self] in shut(fading: true) }
    }
    /// Waits until everything asked for is done. For tests, and for quitting without a click.
    public func finish() { queue.sync {} }

    /// What is heard now, or was heard at another moment on the clock of the Mac.
    public func moment(at host: UInt64? = nil) -> Moment? {
        lock.withLock {
            guard playing, let anchor, !heard.isEmpty else { return nil }
            let now = host ?? mach_absolute_time()
            let since = now >= anchor.host ? AVAudioTime.seconds(forHostTime: now - anchor.host) : -AVAudioTime.seconds(forHostTime: anchor.host - now)
            let sample = Double(anchor.sample) + (since - latency) * soundRate
            guard let bar = heard.last(where: { Double($0.at) <= sample }) else { return nil }
            return Moment(bar: bar, through: min(1, (sample - Double(bar.at)) / Double(bar.frames)))
        }
    }

    /// When the first sound of all is heard, on the clock of the Mac. Nil until it is known.
    public func firstHeard() -> UInt64? {
        lock.withLock {
            guard playing, let anchor, numbers.bars > 0, numbers.restarts == 0 else { return nil }
            let ago = AVAudioTime.hostTime(forSeconds: Double(anchor.sample) / soundRate)
            // the limiter looks 256 samples ahead, so all sound comes out that much later than its place in the song
            return anchor.host > ago ? anchor.host - ago + AVAudioTime.hostTime(forSeconds: latency + 256 / soundRate) : nil
        }
    }

    // MARK: on the queue

    private func give(_ song: Song, jump: Int?) throws {
        guard let script, let live else { return }
        more = true
        _ = try script.call(live, "set", [song.text, script.hand(song.materials), song.version, song.loop ?? -1, jump ?? -1])
    }

    private func position() -> Int {
        guard let engine, engine.isRunning, let node, let time = node.lastRenderTime, time.isSampleTimeValid,
            let mine = node.playerTime(forNodeTime: time)
        else { return lock.withLock { anchor?.sample ?? origin } }
        let sample = origin + max(0, Int(mine.sampleTime))
        if time.isHostTimeValid { lock.withLock { anchor = (sample, time.hostTime) } }
        return sample
    }

    private func tick() {
        guard live != nil else { return }
        guard let engine, engine.isRunning else { return reopen() }
        do {
            try fill()
            guard let script, let live, Double(end - position()) / soundRate > 0.4 else { return }
            // the notes of the coming bar, one at a time, while there is nothing else to do
            let until = Date().addingTimeInterval(0.012)
            while more, Date() < until { more = try script.call(live, "prepare").toBool() }
        } catch { fail(error) }
    }

    /// Keeps enough sound ready, but no more: what is ready cannot be changed.
    private func fill() throws {
        guard let script, let live else { return }
        while true {
            let now = position()
            if Double(end - now) / soundRate > max(0.4, slowest * 2.5 + 0.25), count > 0 { return }
            let began = Date()
            let more: Bool = try autoreleasepool {
                let made = try script.call(live, "next")
                more = true
                guard made.isObject else { return false }
                let left = script.floats(made.forProperty("L")), right = script.floats(made.forProperty("R"))
                let peaks = (try? JSONSerialization.jsonObject(with: Data((made.forProperty("peaks").toString() ?? "").utf8))) as? [String: Double]
                let lights = script.look(made.forProperty("lights"), as: Double.self) { all in
                    stride(from: 0, to: all.count, by: 4).map {
                        Light(range: NSRange(location: Int(all[$0]), length: Int(all[$0 + 1] - all[$0])), from: all[$0 + 2], to: all[$0 + 3])
                    }
                }
                func number(_ key: String) -> Int { Int(made.forProperty(key).toInt32()) }
                if engine != nil {
                    let now = position()
                    if end < now + 256 {  // too late: the music has run out
                        end = now + 4096
                        lock.withLock {
                            numbers.gaps += 1
                            numbers.lastGap = count
                        }
                    }
                }
                let bar = Bar(
                    number: count, at: end, frames: left.count, version: number("id"), section: number("section"), bar: number("bar"),
                    bars: number("bars"), place: number("place"), name: made.forProperty("name").toString() ?? "", peaks: peaks ?? [:], lights: lights)
                self.made?(left, right, end)
                let buffer = PCM.buffer(left, right)
                ready.append((bar, buffer))
                hand(bar, buffer)
                count += 1
                end += left.count
                let took = Date().timeIntervalSince(began)
                slowest = max(took, slowest * 0.85)
                lock.withLock {
                    heard.append(bar)
                    if heard.count > 48 { heard.removeFirst() }
                    numbers.bars += 1
                    if count > 1 { numbers.slowestBar = max(numbers.slowestBar, took) }
                }
                return true
            }
            ready.removeAll { $0.bar.at + $0.bar.frames < now }
            if !more { return }
        }
    }

    private func hand(_ bar: Bar, _ buffer: AVAudioPCMBuffer) {
        guard let node else { return }
        node.scheduleBuffer(buffer, at: AVAudioTime(sampleTime: AVAudioFramePosition(bar.at - origin), atRate: soundRate), options: [], completionHandler: nil)
    }

    /// Starts the sound system on whatever output the Mac uses now, and hands it all bars that were not played yet.
    private func open() -> Bool {
        let engine = AVAudioEngine(), node = AVAudioPlayerNode()
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: PCM.format)
        engine.mainMixerNode.outputVolume = silent ? 0 : 1
        guard engine.outputNode.outputFormat(forBus: 0).channelCount > 0 else { return false }
        if let probe { node.installTap(onBus: 0, bufferSize: 4096, format: PCM.format) { probe($0, $1) } }
        engine.prepare()
        guard (try? engine.start()) != nil else { return false }
        self.engine = engine
        self.node = node
        for (bar, buffer) in ready where bar.at + bar.frames > origin {
            if bar.at >= origin { hand(bar, buffer) } else {
                // the bar that was cut off goes on from the middle
                let gone = origin - bar.at, rest = bar.frames - gone
                let left = Array(UnsafeBufferPointer(start: buffer.floatChannelData![0] + gone, count: rest))
                let right = Array(UnsafeBufferPointer(start: buffer.floatChannelData![1] + gone, count: rest))
                node.scheduleBuffer(PCM.buffer(left, right), at: AVAudioTime(sampleTime: 0, atRate: soundRate), options: [], completionHandler: nil)
            }
        }
        node.play()
        let late = engine.outputNode.presentationLatency
        lock.withLock { latency = late.isFinite ? min(1, max(0, late)) : 0 }
        watcher = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { [weak self] _ in
            guard let self else { return }
            queue.async { [weak self] in self?.changedOutput(engine) }
        }
        return true
    }

    private func changedOutput(_ which: AVAudioEngine) {
        guard which === engine, live != nil else { return }
        retry = .distantPast
        reopen()
    }

    /// Other headphones, a screen with speakers, or none for a while.
    private func reopen() {
        guard Date().timeIntervalSince(retry) > 0.4 else { return }
        retry = Date()
        if engine != nil {
            origin = position()
            closeEngine()
            lock.withLock { anchor = (origin, mach_absolute_time()) }
        }
        if open() { lock.withLock { numbers.restarts += 1 } }
    }

    private func closeEngine() {
        if let watcher { NotificationCenter.default.removeObserver(watcher) }
        watcher = nil
        if probe != nil { node?.removeTap(onBus: 0) }
        node?.stop()
        engine?.stop()
        (node, engine) = (nil, nil)
    }

    private func shut(fading: Bool) {
        timer?.cancel()
        timer = nil
        if fading, let engine, engine.isRunning, !silent {
            for step in stride(from: 9, through: 0, by: -1) {  // no click at the end
                engine.mainMixerNode.outputVolume = Float(step) / 10
                usleep(7000)
            }
            usleep(15000)
        }
        closeEngine()
        (live, script, ready) = (nil, nil, [])
        if let activity { ProcessInfo.processInfo.endActivity(activity) }
        activity = nil
    }

    private func fail(_ error: Error) {
        shut(fading: true)
        lock.withLock { playing = false; heard = [] }
        failed?(error.localizedDescription)
    }
}
