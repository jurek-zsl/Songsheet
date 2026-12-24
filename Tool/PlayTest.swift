import AVFoundation
import CoreAudio
import Foundation
import SongsheetCore

/// noctave playtest song.song seconds [switch|rate|unplug]: plays a song at volume 0 through the real sound system, and compares what
/// comes out of the player with what the engine made, sample by sample. With "switch" the Mac's sound output is changed
/// while it plays, and put back; "rate" changes to one with another sample rate; "unplug" takes the other output away.
/// The other output is a stand-in made of the real one: only real headphones can show that the sound moves to them.
func playTest(_ song: (text: String, materials: Materials), seconds: Double, output: String?) throws {
    final class Tape: @unchecked Sendable {
        let lock = NSLock()
        var wanted: [Float] = [], heard: [Float] = [], pieces: [(at: Int, count: Int)] = []
    }
    let tape = Tape(), player = Player(silent: true)
    player.failed = { stop("Stopped by itself: \($0)") }
    player.made = { left, _, at in
        tape.lock.withLock {
            if tape.wanted.count < at { tape.wanted += [Float](repeating: 0, count: at - tape.wanted.count) }
            tape.wanted += left
        }
    }
    player.probe = { buffer, _ in
        let sound = Array(UnsafeBufferPointer(start: buffer.floatChannelData![0], count: Int(buffer.frameLength)))
        tape.lock.withLock { tape.heard += sound }
    }
    let began = Date()
    player.play(.init(text: song.text, materials: song.materials))
    while player.moment() == nil, Date().timeIntervalSince(began) < 5 { usleep(2000) }
    let first = Date().timeIntervalSince(began)
    var switched = ""
    var moved = true
    if let output {
        let speakers = Output.current()  // the stand-in output is made of these, and the sound system goes straight to them
        func look() -> (bar: Int, sounding: Bool) { (player.moment()?.bar.number ?? -1, [Output.current(), speakers].contains(where: Output.runs)) }
        Thread.sleep(forTimeInterval: seconds / 3)
        let before = look(), other = try Output.make(rate: output == "rate" ? 44100 : nil)
        other.use()
        Thread.sleep(forTimeInterval: seconds / 3)
        let during = look(), there = Output.current() == other.device, restarts = player.counts.restarts
        if output == "unplug" { other.unplug() } else { other.back() }
        Thread.sleep(forTimeInterval: seconds / 3)
        let after = look()
        moved = before.sounding && during.sounding && after.sounding && there && Output.current() == other.old && before.bar < during.bar && during.bar < after.bar && (output != "rate" || (restarts >= 1 && player.counts.restarts > restarts))
        switched = " | bar \(before.bar), other output: bar \(during.bar), sounding \(during.sounding), restarts \(restarts); back: bar \(after.bar), sounding \(after.sounding), restarts \(player.counts.restarts)"
    } else { Thread.sleep(forTimeInterval: seconds) }
    let counts = player.counts
    player.stop()
    player.finish()
    // the tape begins with a little silence before the first sample; find where the music starts, then everything must be the same
    let (wanted, heard) = tape.lock.withLock { (tape.wanted, tape.heard) }
    var wrong = -1, compared = 0
    if output == nil, let a = wanted.firstIndex(where: { abs($0) > 1e-5 }), let b = heard.firstIndex(where: { abs($0) > 1e-5 }) {
        // the very quiet beginning may hide the first sample or two, so try a few places
        for shift in -4...4 where wrong != 0 {
            var bad = 0, n = 0, i = a + 8, j = b + 8 + shift
            while i < wanted.count, j < heard.count {
                if abs(wanted[i] - heard[j]) > 1e-4 { bad += 1 }
                (i, j, n) = (i + 1, j + 1, n + 1)
            }
            if wrong < 0 || bad < wrong { (wrong, compared) = (bad, n) }
        }
    }
    let same = output != nil || (wrong == 0 && Double(compared) > (seconds - 1.5) * soundRate)
    let good = counts.gaps == 0 && same && moved
    print("\(good ? "ok  " : "FAIL") first sound \(Int(first * 1000)) ms, \(counts.bars) bars, gaps \(counts.gaps)\(counts.lastGap.map { " (bar \($0 + 1))" } ?? ""), slowest bar \(Int(counts.slowestBar * 1000)) ms, \(output == nil ? "\(compared / 44100) s compared, \(wrong) samples differ" : "")\(switched)")
    exit(good ? 0 : 1)
}

enum Output {
    private static func property(_ selector: AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    }
    private static let system = AudioObjectID(kAudioObjectSystemObject)

    static func current() -> AudioObjectID {
        var device = AudioObjectID(0), size = UInt32(4), address = property(kAudioHardwarePropertyDefaultOutputDevice)
        AudioObjectGetPropertyData(system, &address, 0, nil, &size, &device)
        return device
    }
    /// Whether this program itself sends sound to it.
    static func runs(_ device: AudioObjectID) -> Bool {
        var on = UInt32(0), size = UInt32(4), address = property(kAudioDevicePropertyDeviceIsRunning)
        AudioObjectGetPropertyData(device, &address, 0, nil, &size, &on)
        return on != 0
    }
    private static func use(_ device: AudioObjectID) {
        var device = device, address = property(kAudioHardwarePropertyDefaultOutputDevice)
        AudioObjectSetPropertyData(system, &address, 0, nil, 4, &device)
        usleep(200_000)
    }
    private static func rate(_ device: AudioObjectID) -> Double {
        var rate = 0.0, size = UInt32(8), address = property(kAudioDevicePropertyNominalSampleRate)
        AudioObjectGetPropertyData(device, &address, 0, nil, &size, &rate)
        return rate
    }
    private static func set(_ device: AudioObjectID, rate: Double) {
        var rate = rate, address = property(kAudioDevicePropertyNominalSampleRate)
        AudioObjectSetPropertyData(device, &address, 0, nil, 8, &rate)
        usleep(300_000)
    }

    /// A second output, made out of the one in use.
    struct Other {
        let old: AudioObjectID, device: AudioObjectID, oldRate: Double
        func use() { Output.use(device) }
        func back() {
            Output.use(old)
            unplug()
        }
        func unplug() {
            AudioHardwareDestroyAggregateDevice(device)
            usleep(300_000)
            if Output.rate(old) != oldRate { Output.set(old, rate: oldRate) }
        }
    }
    static func make(rate: Double?) throws -> Other {
        let old = current()
        var name: Unmanaged<CFString>?, size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size), address = property(kAudioDevicePropertyDeviceUID)
        guard AudioObjectGetPropertyData(old, &address, 0, nil, &size, &name) == noErr, let uid = name?.takeRetainedValue() as String? else { throw SongError("There is no sound output to test with.") }
        let about: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Songsheet test", kAudioAggregateDeviceUIDKey: "songsheet-test-\(getpid())",
            kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: uid]], kAudioAggregateDeviceMainSubDeviceKey: uid,
        ]
        let oldRate = self.rate(old)
        var device = AudioObjectID(0)
        guard AudioHardwareCreateAggregateDevice(about as CFDictionary, &device) == noErr else { throw SongError("A second output could not be made.") }
        usleep(500_000)
        if let rate { set(device, rate: rate) }
        return Other(old: old, device: device, oldRate: oldRate)
    }
}
