import AVFoundation
import CoreAudio
import Foundation
import SongsheetCore

/// noctave playtest song.song seconds [switch]: plays a song at volume 0 through the real sound system, and compares what
/// comes out of the player with what the engine made, sample by sample. With "switch" the Mac's sound output is changed
/// while it plays, and put back.
func playTest(_ song: (text: String, waves: [String: Wave]), seconds: Double, output: String?) throws {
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
    player.play(.init(text: song.text, waves: song.waves))
    while player.moment() == nil, Date().timeIntervalSince(began) < 5 { usleep(2000) }
    let first = Date().timeIntervalSince(began)
    var switched = ""
    if output == "switch" {
        Thread.sleep(forTimeInterval: seconds / 3)
        let before = player.moment()
        let back = try Output.change()
        Thread.sleep(forTimeInterval: seconds / 3)
        let during = player.counts, there = player.moment()
        back()
        Thread.sleep(forTimeInterval: seconds / 3)
        let after = player.moment()
        switched = " | output changed at bar \(before.map { "\($0.bar.number)" } ?? "?"), restarts \(during.restarts), then bar \(there.map { "\($0.bar.number)" } ?? "?"), back: restarts \(player.counts.restarts), bar \(after.map { "\($0.bar.number)" } ?? "?")"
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
    let good = counts.gaps == 0 && same && (output == nil || counts.restarts >= 1)
    print("\(good ? "ok  " : "FAIL") first sound \(Int(first * 1000)) ms, \(counts.bars) bars, gaps \(counts.gaps), slowest bar \(Int(counts.slowestBar * 1000)) ms, \(output == nil ? "\(compared / 44100) s compared, \(wrong) samples differ" : "")\(switched)")
    exit(good ? 0 : 1)
}

enum Output {
    private static func property(_ selector: AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    }
    private static let system = AudioObjectID(kAudioObjectSystemObject)

    private static func current() -> AudioObjectID {
        var device = AudioObjectID(0), size = UInt32(4), address = property(kAudioHardwarePropertyDefaultOutputDevice)
        AudioObjectGetPropertyData(system, &address, 0, nil, &size, &device)
        return device
    }
    private static func use(_ device: AudioObjectID) {
        var device = device, address = property(kAudioHardwarePropertyDefaultOutputDevice)
        AudioObjectSetPropertyData(system, &address, 0, nil, 4, &device)
    }
    /// Makes a second output out of the one in use, at another speed, and changes to it. Gives a way back that also removes it.
    static func change() throws -> () -> Void {
        let old = current()
        var name: Unmanaged<CFString>?, size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size), address = property(kAudioDevicePropertyDeviceUID)
        guard AudioObjectGetPropertyData(old, &address, 0, nil, &size, &name) == noErr, let uid = name?.takeRetainedValue() as String? else { throw SongError("There is no sound output to test with.") }
        let about: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Songsheet test", kAudioAggregateDeviceUIDKey: "songsheet-test-\(getpid())",
            kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: uid]], kAudioAggregateDeviceMainSubDeviceKey: uid,
        ]
        var device = AudioObjectID(0)
        guard AudioHardwareCreateAggregateDevice(about as CFDictionary, &device) == noErr else { throw SongError("A second output could not be made.") }
        usleep(500_000)
        use(device)
        usleep(200_000)
        guard current() == device else {
            AudioHardwareDestroyAggregateDevice(device)
            throw SongError("The output could not be changed.")
        }
        return {
            use(old)
            usleep(500_000)
            AudioHardwareDestroyAggregateDevice(device)
        }
    }
}
