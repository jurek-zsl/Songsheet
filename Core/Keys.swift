import AVFoundation
import CoreMIDI
import os

/// The MIDI keyboards that are connected to this Mac. What is pressed is told to `heard`, on a thread of its own.
public final class Keyboards: @unchecked Sendable {
    public struct Key: Sendable {
        public let note: Int
        /// From 1 to 127, or 0 when the key is let go.
        public let force: Int
        /// When it happened, on the clock of the Mac.
        public let host: UInt64
    }
    private let lock = NSLock()
    private var client = MIDIClientRef(), port = MIDIPortRef()
    private var known: [MIDIEndpointRef: String] = [:]
    private let heard: @Sendable (Key) -> Void
    private let changed: @Sendable ([String]) -> Void

    /// `changed` gets the names of the keyboards, now and whenever one is plugged in or taken away.
    public init(heard: @escaping @Sendable (Key) -> Void, changed: @escaping @Sendable ([String]) -> Void) {
        (self.heard, self.changed) = (heard, changed)
        MIDIClientCreateWithBlock("Songsheet" as CFString, &client) { [weak self] message in
            if message.pointee.messageID == .msgSetupChanged { self?.look() }
        }
        MIDIInputPortCreateWithProtocol(client, "Keys" as CFString, ._1_0, &port) { list, _ in
            for packet in list.unsafeSequence() {
                let host = packet.pointee.timeStamp
                for word in packet.words() {
                    // one word each: kind 2, group, status and channel, key, force
                    guard word >> 28 == 2 else { continue }
                    let status = word >> 20 & 15, note = Int(word >> 8 & 127), force = Int(word & 127)
                    guard status == 9 || status == 8 else { continue }
                    heard(Key(note: note, force: status == 9 ? force : 0, host: host == 0 ? mach_absolute_time() : host))
                }
            }
        }
        look()
    }
    deinit { MIDIClientDispose(client) }

    private func look() {
        let names = lock.withLock { () -> [String] in
            var now: [MIDIEndpointRef: String] = [:]
            for i in 0..<MIDIGetNumberOfSources() {
                let source = MIDIGetSource(i)
                var name: Unmanaged<CFString>?
                MIDIObjectGetStringProperty(source, kMIDIPropertyDisplayName, &name)
                now[source] = name?.takeRetainedValue() as String? ?? "MIDI keyboard"
                if known[source] == nil { MIDIPortConnectSource(port, source, nil) }
            }
            known = now
            return now.values.sorted()
        }
        changed(names)
    }
}

/// Plays one sound of a song by hand, with as little delay as the speakers allow: the notes are made beforehand, one in every
/// six keys, and the keys between play a neighbour a little faster or slower.
public final class HandPlayer: @unchecked Sendable {
    private struct Recording {
        let key: Int
        let left: [Float], right: [Float]
    }
    private struct Voice {
        var key = -1, recording = 0, at = 0.0, speed = 1.0, gain: Float = 0, fall: Float = 1, level: Float = 1
    }
    private struct State {
        var recordings: [Recording] = []
        var voices = [Voice](repeating: Voice(), count: 24)
        var next = 0
    }
    private let state = OSAllocatedUnfairLock(uncheckedState: State())
    private let engine = AVAudioEngine()
    private var node: AVAudioSourceNode?
    private let silent: Bool
    private let work = DispatchQueue(label: "songsheet.hand", qos: .userInitiated)
    private let turn = OSAllocatedUnfairLock(initialState: 0)

    static let roots = [60, 66, 54, 72, 48, 78, 42, 84, 36, 90, 30, 96, 24]

    public init(silent: Bool = ProcessInfo.processInfo.environment["SONGSHEET_SILENT"] == "1") { self.silent = silent }

    /// Makes the notes of a sound. The middle ones are ready first; `ready` is called then.
    public func use(_ sound: String, of text: String, materials: Materials, ready: @escaping @Sendable () -> Void = {}) {
        let mine = turn.withLock { $0 += 1; return $0 }
        let song = Reader.shared.tones(text, sound: sound, notes: Self.roots.map { Exchange.step([$0]) })
        work.async { [self] in
            guard let render = try? Render(song, materials: materials) else { return }
            var made: [Recording] = []
            for key in Self.roots {
                guard turn.withLock({ $0 }) == mine, let bar = try? render.next(), bar.place >= 0 else { return }
                made.append(Recording(key: key, left: bar.left, right: bar.right))
                let now = made
                state.withLockUnchecked { state in
                    if now.count == 1 { state.voices = state.voices.map { _ in Voice() } }
                    state.recordings = now
                }
                if made.count == 1 { ready() }
            }
        }
    }

    public func start() {
        guard !engine.isRunning else { return }
        if node == nil {
            let state = state, format = PCM.format
            let node = AVAudioSourceNode(format: format) { quiet, _, count, list in
                let out = UnsafeMutableAudioBufferListPointer(list), n = Int(count)
                let left = out[0].mData!.assumingMemoryBound(to: Float.self), right = out[out.count > 1 ? 1 : 0].mData!.assumingMemoryBound(to: Float.self)
                for i in 0..<n { (left[i], right[i]) = (0, 0) }
                // if the notes are being changed just now, this short moment is silent
                state.withLockIfAvailableUnchecked { Self.mix(&$0, left, right, n) }
                return noErr
            }
            self.node = node
            engine.attach(node)
            engine.connect(node, to: engine.mainMixerNode, format: format)
        }
        engine.mainMixerNode.outputVolume = silent ? 0 : 1
        engine.prepare()
        try? engine.start()
    }
    public func stop() { engine.stop() }

    /// Lets a sound be made without speakers, for the tests.
    func mix(_ count: Int) -> [Float] {
        var left = [Float](repeating: 0, count: count), right = left
        state.withLockUnchecked { state in left.withUnsafeMutableBufferPointer { l in right.withUnsafeMutableBufferPointer { r in Self.mix(&state, l.baseAddress!, r.baseAddress!, count) } } }
        return left
    }
    private static func mix(_ state: inout State, _ left: UnsafeMutablePointer<Float>, _ right: UnsafeMutablePointer<Float>, _ count: Int) {
        for v in state.voices.indices where state.voices[v].key >= 0 {
            var voice = state.voices[v]
            state.recordings[voice.recording].left.withUnsafeBufferPointer { l in
                state.recordings[voice.recording].right.withUnsafeBufferPointer { r in
                    for i in 0..<count {
                        let k = Int(voice.at), part = Float(voice.at - Double(k))
                        guard k + 1 < l.count, voice.level > 0.0005 else { voice.key = -1; break }
                        let gain = voice.gain * voice.level
                        left[i] += (l[k] + (l[k + 1] - l[k]) * part) * gain
                        right[i] += (r[k] + (r[k + 1] - r[k]) * part) * gain
                        voice.at += voice.speed
                        voice.level *= voice.fall
                    }
                }
            }
            state.voices[v] = voice
        }
    }

    public func press(_ key: Int, force: Int) {
        state.withLockUnchecked { state in
            guard let nearest = state.recordings.indices.min(by: { abs(state.recordings[$0].key - key) < abs(state.recordings[$1].key - key) }) else { return }
            let v = state.voices.firstIndex { $0.key < 0 } ?? state.next
            state.next = (v + 1) % state.voices.count
            state.voices[v] = Voice(key: key, recording: nearest, at: 0, speed: pow(2, Double(key - state.recordings[nearest].key) / 12), gain: powf(Float(force) / 90, 1.4), fall: 1, level: 1)
        }
    }
    public func release(_ key: Int) {
        // gone after about a sixth of a second
        state.withLockUnchecked { state in for v in state.voices.indices where state.voices[v].key == key && state.voices[v].fall == 1 { state.voices[v].fall = 0.99915 } }
    }
}
