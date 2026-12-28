import AVFoundation
import CoreMIDI
import os
import XCTest

@testable import SongsheetCore

/// A test bundle has no just-in-time compiler, so the engine is slow in here: only short songs. Tests/run.sh does the rest with the noctave tool.
final class CoreTests: XCTestCase {
    private var folder: URL!
    private let tiny = "tempo 240\nplay: a, b\n[a]\npiano: C4 E4 G4 .\n[b]\nbass: C2 - G2 .\nkick: x x x x"

    override func setUpWithError() throws {
        folder = FileManager.default.temporaryDirectory.appending(path: "songsheet-tests-\(UUID().uuidString)", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        setenv("SONGSHEET_HOME", folder.path, 1)
    }
    override func tearDownWithError() throws { try FileManager.default.removeItem(at: folder) }

    func testReaderSaysWhatAndWhere() throws {
        let text = "tempo 100\npiano: C4 H9 é C4\nkazoo: C4", report = try Reader.shared.read(text)
        XCTAssertEqual(report.problems.map { (text as NSString).substring(with: $0.range) }, ["H9", "é", "kazoo"])
        XCTAssertEqual(text.lineAndColumn(at: report.problems[1].start).line, 2)
        XCTAssertEqual(text.lineAndColumn(at: report.problems[2].start).column, 1)
        XCTAssertEqual(report.events, 2)
    }
    func testPartsAreFoundByNameAndNumber() throws {
        let report = try Reader.shared.read(tiny)
        XCTAssertEqual(report.place("b"), 1)
        XCTAssertEqual(report.place("1"), 0)
        XCTAssertNil(report.place("c"))
        XCTAssertEqual(report.seconds, 2, accuracy: 1e-9)
    }
    func testStartersAreAllThere() {
        XCTAssertEqual(Starter.all.count, 31)
        XCTAssertEqual(Starter.on(.whole).count, 6)
        XCTAssertEqual(Starter.on(.kinds).count, 13)
        XCTAssertFalse(Starter.all.contains { $0.about.isEmpty || $0.text.hasPrefix("//") })
        XCTAssert(Shipped.guide().hasPrefix("# Noctave 2.0"))
    }

    func testWavIsCompleteAndNeverReplacesAFile() throws {
        let target = folder.appending(path: "a.wav"), first = try Exporter.save(tiny, as: .wav, to: target)
        XCTAssertEqual(first.lastPathComponent, "a.wav")
        let file = try AVAudioFile(forReading: first)
        XCTAssertGreaterThan(file.length, AVAudioFramePosition(2 * soundRate))
        XCTAssertEqual(file.fileFormat.sampleRate, 44100)
        let second = try Exporter.save(tiny, as: .wav, to: target)
        XCTAssertNotEqual(second, first)
        XCTAssertEqual(try Data(contentsOf: first), try Data(contentsOf: second))
        XCTAssertEqual(try Exporter.save(tiny, as: .wav, to: target, replacing: true), first)
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: folder.path).filter { $0.hasSuffix(".wav") }.count, 2)
    }
    func testTracksAndMusicFile() throws {
        let tracks = try Exporter.save(tiny, as: .tracks, to: folder.appending(path: "Tracks"))
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: tracks.path).sorted(), ["a - piano.wav", "b - bass.wav", "b - kick.wav", "everything.wav"])
        let music = try Exporter.save(tiny, as: .m4a, to: folder.appending(path: "a.m4a")), whole = try AVAudioFile(forReading: tracks.appending(path: "everything.wav"))
        XCTAssertEqual(Double(try AVAudioFile(forReading: music).length), Double(whole.length), accuracy: 4096)
    }
    func testALoopIsOnePartWithItsLoopPoints() throws {
        let made = try Exporter.save(tiny, as: .loop, to: folder.appending(path: "a.wav"), place: 1), file = try AVAudioFile(forReading: made)
        XCTAssertEqual(file.length, 44100)
        let points = SFZ.loop(in: made)
        XCTAssertEqual(points.start, 0)
        XCTAssertEqual(points.end, 44099)  // the last sample that is played, not the one after it
        let data = try Data(contentsOf: made)
        XCTAssertEqual(data.count, 44 + 44100 * 4 + 68)
        XCTAssertEqual(data[4..<8].reversed().reduce(0) { $0 << 8 | Int($1) }, data.count - 8)
        XCTAssertEqual(SFZ.loop(in: try Exporter.save(tiny, as: .wav, to: folder.appending(path: "b.wav"))).end, 0)
        XCTAssertEqual(try AVAudioFile(forReading: Exporter.save(tiny, as: .loop, to: folder.appending(path: "c.wav"))).length, 88200)
    }
    func testKindsAreFoundByTheEndingOfTheFile() {
        XCTAssertEqual(["wav", "WAV", "m4a", "mid", "musicxml", ""].map(Exporter.Kind.init(ending:)), [.wav, .wav, .m4a, .mid, .musicxml, .tracks])
        XCTAssertNil(Exporter.Kind(ending: "loop"))
        XCTAssertNil(Exporter.Kind(ending: "tracks"))
    }
    func testCancellingLeavesNothing() throws {
        var count = 0
        XCTAssertThrowsError(try Exporter.save(tiny, as: .wav, to: folder.appending(path: "a.wav"), cancelled: { count += 1; return count > 1 })) { XCTAssert($0 is CancellationError) }
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: folder.path), [])
    }

    func testOnlyInsideTheFolder() throws {
        let songs = folder.appending(path: "Songs"), other = folder.appending(path: "Songs2")
        for url in [songs, other] { try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true) }
        let secret = other.appending(path: "x.wav")
        XCTAssertTrue(songs.appending(path: "a/b.song").isInside(songs))
        XCTAssertFalse(secret.isInside(songs))
        XCTAssertFalse(songs.appending(path: "../Songs2/x.wav").isInside(songs))
        XCTAssertFalse(songs.isInside(songs))
        try FileManager.default.createSymbolicLink(at: songs.appending(path: "link"), withDestinationURL: other)
        XCTAssertFalse(songs.appending(path: "link/x.wav").isInside(songs))
        XCTAssertFalse(songs.appending(path: "link/new/x.wav").isInside(songs))
        // links to nowhere, and one that goes round
        try FileManager.default.createSymbolicLink(at: songs.appending(path: "nowhere.song"), withDestinationURL: other.appending(path: "made.song"))
        XCTAssertFalse(songs.appending(path: "nowhere.song").isInside(songs))
        try FileManager.default.createSymbolicLink(atPath: songs.appending(path: "round.song").path, withDestinationPath: "round2.song")
        try FileManager.default.createSymbolicLink(atPath: songs.appending(path: "round2.song").path, withDestinationPath: "round.song")
        XCTAssertFalse(songs.appending(path: "round.song").isInside(songs))
    }
    func testSoundFiles() throws {
        let songs = folder.appending(path: "Songs"), wave = try Exporter.save("C4", as: .wav, to: folder.appending(path: "hit.wav"))
        try FileManager.default.createDirectory(at: songs, withIntermediateDirectories: true)
        try FileManager.default.copyItem(at: wave, to: songs.appending(path: "hit.wav"))
        let shelf = SampleShelf()
        func report(_ text: String) throws -> Report { try Reader.shared.read(text) }
        let near = shelf.open(try report("sample a: hit.wav\nsample b: \(wave.path)\nsample c: none.wav"), beside: songs, reach: .inside([songs]))
        XCTAssertEqual(near.materials.waves.keys.sorted(), ["a"])
        XCTAssertEqual(near.missing.keys.sorted(), ["b", "c"])
        XCTAssertEqual(shelf.open(try report("sample b: \(wave.path)"), beside: nil).materials.waves.count, 1)
        let sound = try Render("sample a: hit.wav\ntempo 240\na: C4 1 x .", materials: near.materials)
        var top: Float = 0
        while let bar = try sound.next() { top = max(top, bar.left.map(abs).max() ?? 0) }
        XCTAssertGreaterThan(top, 0.01)
    }
    /// A microphone that hears the song itself: put back into the song, the take must stand on the same place.
    func testARecordingStandsWhereItWasSung() throws {
        for (rate, early) in [(48000.0, 0.3), (44100.0, -0.12)] {  // the recording began before the song, or after it
            let recorder = Recorder(to: folder.appending(path: "Recordings/take \(Int(rate)).wav"))
            let format = try XCTUnwrap(AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1))
            try recorder.open(format)
            let began: UInt64 = 5_000_000_000, step = 1024, click = Int(rate * (early + 0.5))  // sung half a second into the song
            for n in 0..<60 {
                let buffer = try XCTUnwrap(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(step)))
                buffer.frameLength = AVAudioFrameCount(step)
                for i in 0..<step { buffer.floatChannelData![0][i] = (0..<200).contains(n * step + i - click) ? 0.5 : 0 }
                recorder.take(buffer, at: began + AVAudioTime.hostTime(forSeconds: Double(n * step) / rate))
            }
            XCTAssertEqual(recorder.look().peak, 0.5)
            let heard = early >= 0 ? began + AVAudioTime.hostTime(forSeconds: early) : began - AVAudioTime.hostTime(forSeconds: -early)
            let offset = recorder.stop(heard: heard)
            XCTAssertEqual(offset, early, accuracy: 0.0001)
            let song = "tempo 240\nmaster: space 0\nkick volume 0: x . . . | . . . .\n"
            let change = try XCTUnwrap(Reader.shared.addTake(song, part: 0, name: "take1", file: "Recordings/\(recorder.file.lastPathComponent)", offset: offset))
            let text = (song as NSString).replacingCharacters(in: change.range, with: change.text), report = try Reader.shared.read(text)
            XCTAssertEqual(report.problems, [], text)
            let found = SampleShelf().open(report, beside: folder), render = try Render(text, materials: found.materials)
            XCTAssertEqual(found.missing, [:])
            var all: [Float] = []
            while let bar = try render.next() { all += bar.left }
            let first = try XCTUnwrap(all.firstIndex { abs($0) > 0.02 })
            // the limiter looks 256 samples ahead, for this sound as for all others
            XCTAssertEqual(Double(first - 256) / 44100, 0.5, accuracy: 0.001, text)
        }
    }
    /// A keyboard that exists only for this test is plugged in, played and pulled out.
    func testAMidiKeyboard() throws {
        let box = OSAllocatedUnfairLock(initialState: (keys: [Keyboards.Key](), names: [[String]]()))
        let come = expectation(description: "keys"), listed = expectation(description: "names")
        listed.assertForOverFulfill = false
        let name = "Songsheet test \(UUID().uuidString.prefix(6))"
        let boards = Keyboards(heard: { key in if box.withLock({ $0.keys.append(key); return $0.keys.count }) == 4 { come.fulfill() } }, changed: { names in
            box.withLock { $0.names.append(names) }
            if names.contains(name) { listed.fulfill() }
        })
        var client = MIDIClientRef(), source = MIDIEndpointRef()
        MIDIClientCreateWithBlock("test" as CFString, &client, nil)
        XCTAssertEqual(MIDISourceCreateWithProtocol(client, name as CFString, ._1_0, &source), noErr)
        defer { MIDIClientDispose(client) }
        let until = Date().addingTimeInterval(5)
        while !box.withLock({ $0.names.contains { $0.contains(name) } }), Date() < until { RunLoop.main.run(until: Date().addingTimeInterval(0.05)) }
        wait(for: [listed], timeout: 1)
        // two keys down, one let go, the other let go with force 0; and a pedal, which is not a key
        for word: UInt32 in [0x2090_3C50, 0x2090_4028, 0x20B0_407F, 0x2080_3C00, 0x2090_4000] {
            var list = MIDIEventList()
            let packet = MIDIEventListInit(&list, ._1_0)
            _ = [word].withUnsafeBufferPointer { MIDIEventListAdd(&list, MemoryLayout<MIDIEventList>.size, packet, mach_absolute_time(), 1, $0.baseAddress!) }
            MIDIReceivedEventList(source, &list)
        }
        wait(for: [come], timeout: 5)
        XCTAssertEqual(box.withLock { $0.keys.map { [$0.note, $0.force] } }, [[60, 80], [64, 40], [60, 0], [64, 0]])
        withExtendedLifetime(boards) {}
    }
    func testPlayingByHand() throws {
        let player = HandPlayer(silent: true), ready = expectation(description: "ready")
        player.use("mine", of: "sound mine: sine\npiano: C4", materials: .init()) { ready.fulfill() }
        wait(for: [ready], timeout: 60)
        func hertz(_ wave: [Float]) -> Double {
            var last = 0.0, first = 0.0, n = 0
            for i in 1..<wave.count where wave[i - 1] < 0 && wave[i] >= 0 {
                let at = Double(i) - Double(wave[i] / (wave[i] - wave[i - 1]))
                if n == 0 { first = at }
                (last, n) = (at, n + 1)
            }
            return Double(n - 1) * 44100 / (last - first)
        }
        player.press(63, force: 90)
        let wave = player.mix(22050)
        XCTAssertEqual(1200 * log2(hertz(Array(wave[4000...])) / 440), -600, accuracy: 3)
        player.release(63)
        _ = player.mix(22050)
        XCTAssertEqual(player.mix(2000).map(abs).max(), 0, "it stops when the key is let go")
    }
    func testNotesInAndOut() throws {
        let song = "tempo 100\n[a]\npiano: C4 D4 E4 F4\nkick: x...x...x...x...\n", mid = folder.appending(path: "a.mid"), sheet = folder.appending(path: "a.musicxml")
        try Exporter.save(song, as: .mid, to: mid)
        try Exporter.save(song, as: .musicxml, to: sheet)
        let made = try Exchange.song(midi: Data(contentsOf: mid), name: "a")
        XCTAssertEqual(made.said, [])
        XCTAssertTrue(made.text.contains("[a]\npiano: C4 D4 E4 F4\nkick: x...x...x...x..."), made.text)
        XCTAssertEqual(try XMLDocument(contentsOf: sheet).rootElement()?.elements(forName: "part").count, 2)
        XCTAssertThrowsError(try Exchange.song(midi: Data([1, 2, 3]), name: "a")) { XCTAssertEqual($0.localizedDescription, "This is not a MIDI file that can be read.") }
        XCTAssertEqual(try Exchange.line(song, part: 0, [.init(bar: 0, through: 0.26, endBar: 0, endThrough: 0.49, key: 61, force: 80)], sound: "organ"), "organ: . C#4 . .")
    }
    func testScalaFiles() throws {
        try Data("! two.scl\nTwo notes\n 2\n 3/2\n 2/1\n".utf8).write(to: folder.appending(path: "two.scl"))
        try Data("not a scale".utf8).write(to: folder.appending(path: "bad.scl"))
        let report = try Reader.shared.read("scale two: two.scl\nscale bad: bad.scl\nscale none: none.scl\nkey C two\npiano: 1 2")
        XCTAssertEqual(report.problems, [])
        let found = SampleShelf().open(report, beside: folder)
        XCTAssertEqual(found.missing.keys.sorted(), ["scale bad", "scale none"])
        XCTAssertEqual(Array(found.materials.scales.keys), ["two.scl"])
        XCTAssertEqual(report.sampleAt["scale bad"]?.count, 2)
    }
    func testChangingAFileKeepsTheOldVersion() throws {
        let url = folder.appending(path: "a.song")
        try Data("one".utf8).write(to: url)
        try MCPTools.keepVersion(of: url)
        try Data("two".utf8).write(to: url, options: .atomic)
        let old = try XCTUnwrap(NSFileVersion.otherVersionsOfItem(at: url)?.first)
        XCTAssertEqual(try String(contentsOf: old.url, encoding: .utf8), "one")
        try NSFileVersion.removeOtherVersionsOfItem(at: url)
    }

    /// A tone of 1000 hertz, 20 decibels below full, is -20 LUFS. The standard says so.
    func testLoudnessOfATone() throws {
        var meter = LoudnessMeter()
        let turn: Double = 2 * Double.pi * 997 / 44100
        let tone: [Float] = (0..<132_300).map { (i: Int) -> Float in Float(0.1 * sin(turn * Double(i))) }
        meter.add(tone, tone)
        XCTAssertEqual(try XCTUnwrap(meter.loudness()), -20, accuracy: 0.1)
        XCTAssertNil(LoudnessMeter().loudness())
    }
    func testMeasuring() throws {
        let whole = try Measurements.measure(tiny), loud = try Measurements.measure("volume 40\n" + tiny)
        XCTAssertEqual(whole.parts.map(\.name), ["a", "b"])
        XCTAssertEqual(Set(whole.tracks.map(\.track)), ["piano", "bass", "kick"])
        XCTAssertLessThan(try XCTUnwrap(loud.loudnessLUFS), try XCTUnwrap(whole.loudnessLUFS) - 4)
        XCTAssertEqual(whole.balancePercent.values.reduce(0, +), 100, accuracy: 0.5)
    }
}
