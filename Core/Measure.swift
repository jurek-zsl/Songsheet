import Accelerate
import Foundation

/// Loudness as broadcasters measure it (ITU-R BS.1770), kept in slices of a tenth of a second so that any stretch can be asked for.
struct LoudnessMeter {
    private struct Biquad {
        var b0 = 0.0, b1 = 0.0, b2 = 0.0, a1 = 0.0, a2 = 0.0, z1 = 0.0, z2 = 0.0
        mutating func run(_ x: Double) -> Double {
            let y = b0 * x + z1
            z1 = b1 * x - a1 * y + z2
            z2 = b2 * x - a2 * y
            return y
        }
    }
    private static let slice = 4410
    private var shelf: [Biquad], pass: [Biquad]
    private var energy = 0.0, inSlice = 0
    private(set) var slices: [Double] = []

    init() {
        // the two filters of the standard, worked out for 44100 samples a second
        var k = tan(.pi * 1681.974450955533 / soundRate)
        let q = 0.7071752369554196, high = pow(10, 3.999843853973347 / 20), mid = pow(high, 0.4996667741545416)
        var a0 = 1 + k / q + k * k
        let first = Biquad(
            b0: (high + mid * k / q + k * k) / a0, b1: 2 * (k * k - high) / a0, b2: (high - mid * k / q + k * k) / a0,
            a1: 2 * (k * k - 1) / a0, a2: (1 - k / q + k * k) / a0)
        k = tan(.pi * 38.13547087602444 / soundRate)
        let r = 0.5003270373238773
        a0 = 1 + k / r + k * k
        let second = Biquad(b0: 1, b1: -2, b2: 1, a1: 2 * (k * k - 1) / a0, a2: (1 - k / r + k * k) / a0)
        shelf = [first, first]
        pass = [second, second]
    }
    mutating func add(_ left: [Float], _ right: [Float]) {
        for i in 0..<left.count {
            let l = pass[0].run(shelf[0].run(Double(left[i]))), r = pass[1].run(shelf[1].run(Double(right[i])))
            energy += l * l + r * r
            inSlice += 1
            if inSlice == Self.slice {
                slices.append(energy / Double(inSlice))
                (energy, inSlice) = (0, 0)
            }
        }
    }
    /// LUFS of a stretch, or nil if it is silent. Quiet moments do not count, as the standard says.
    func loudness(_ stretch: Range<Int>? = nil) -> Double? {
        let part = Array(slices[(stretch ?? 0..<slices.count).clamped(to: 0..<slices.count)])
        var blocks = part.count < 4 ? [part.reduce(0, +) / Double(max(1, part.count))] : (0...part.count - 4).map { part[$0..<$0 + 4].reduce(0, +) / 4 }
        func level(_ x: Double) -> Double { -0.691 + 10 * log10(max(x, 1e-12)) }
        blocks = blocks.filter { level($0) > -70 }
        guard !blocks.isEmpty else { return nil }
        let gate = level(blocks.reduce(0, +) / Double(blocks.count)) - 10
        blocks = blocks.filter { level($0) > gate }
        return blocks.isEmpty ? nil : level(blocks.reduce(0, +) / Double(blocks.count))
    }
}

/// How the sound is spread from deep to bright, and from side to side.
private final class Balance {
    static let names = ["below_60", "60_to_250", "250_to_2000", "2000_to_8000", "above_8000"]
    private static let edges = [60.0, 250, 2000, 8000, 1e9], size = 4096
    private let transform = vDSP.FFT(log2n: 12, radix: .radix2, ofType: DSPSplitComplex.self)!
    private let window = vDSP.window(ofType: Float.self, usingSequence: .hanningDenormalized, count: size, isHalfWindow: false)
    private var waiting: [Float] = []
    private(set) var bands = [Double](repeating: 0, count: 5)
    private var mid = 0.0, side = 0.0

    func add(_ left: [Float], _ right: [Float]) {
        for i in 0..<left.count {
            let m = (left[i] + right[i]) / 2, s = (left[i] - right[i]) / 2
            mid += Double(m * m)
            side += Double(s * s)
            waiting.append(m)
        }
        var at = 0
        while at + Self.size <= waiting.count {
            look(Array(waiting[at..<at + Self.size]))
            at += Self.size
        }
        waiting.removeFirst(at)
    }
    private func look(_ block: [Float]) {
        let half = Self.size / 2, shaped = vDSP.multiply(block, window)
        var re = [Float](repeating: 0, count: half), im = re
        let power: [Float] = re.withUnsafeMutableBufferPointer { re in
            im.withUnsafeMutableBufferPointer { im in
                var split = DSPSplitComplex(realp: re.baseAddress!, imagp: im.baseAddress!)
                shaped.withUnsafeBytes { vDSP_ctoz($0.bindMemory(to: DSPComplex.self).baseAddress!, 2, &split, 1, vDSP_Length(half)) }
                transform.forward(input: split, output: &split)
                return (0..<half).map { $0 == 0 ? 0 : split.realp[$0] * split.realp[$0] + split.imagp[$0] * split.imagp[$0] }
            }
        }
        for i in 1..<half {
            let hertz = Double(i) * soundRate / Double(Self.size)
            bands[Self.edges.firstIndex { hertz < $0 }!] += Double(power[i])
        }
    }
    var shares: [String: Double] {
        let all = bands.reduce(0, +)
        return all > 0 ? Dictionary(uniqueKeysWithValues: zip(Self.names, bands.map { rounded(100 * $0 / all) })) : [:]
    }
    var width: Double { mid > 0 ? rounded((side / mid).squareRoot(), 2) : 0 }
}

private func rounded(_ x: Double, _ digits: Int = 1) -> Double {
    let p = pow(10, Double(digits))
    return (x * p).rounded() / p + 0  // no "-0"
}
private func decibels(_ x: Double) -> Double { rounded(20 * log10(max(x, 1e-6))) }

/// Numbers about how a song sounds, for somebody who cannot hear it.
public struct Measurements: Codable, Sendable {
    public struct Part: Codable, Sendable {
        public let place: Int
        public let name: String
        public let startSeconds: Double
        public let seconds: Double
        public let loudnessLUFS: Double?
        public let peakDB: Double
        public let balancePercent: [String: Double]
        public let width: Double
    }
    public struct Track: Codable, Sendable {
        public let part: String
        public let track: String
        /// How loud it is while it sounds.
        public let levelDB: Double
        public let peakDB: Double
        public let soundingPercent: Double
    }
    public let seconds: Double
    public let loudnessLUFS: Double?
    public let truePeakDB: Double
    public let clippedSamples: Int
    public let balancePercent: [String: Double]
    public let width: Double
    public let parts: [Part]
    public let tracks: [Track]

    /// Renders the song, or one place of it, and measures it.
    public static func measure(_ text: String, materials: Materials = .init(), place: Int? = nil, cancelled: () -> Bool = { false }) throws -> Measurements {
        let report = try Reader.shared.read(text)
        guard report.events > 0 else { throw SongError("There is no music in this song yet.") }
        let render = try Render(text, materials: materials, place: place, stems: true)
        var meter = LoudnessMeter(), top = 0.0, clipped = 0, frames = 0
        let whole = Balance()
        struct Stretch { let place: Int, from: Int; var to: Int, top = 0.0; let balance = Balance() }
        struct Level { var energy = 0.0, count = 0, top = 0.0, all = 0 }
        var parts: [Stretch] = [], tracks: [String: Level] = [:], order: [String] = []
        var tail = [[Float]](repeating: [Float](repeating: 0, count: 12), count: 2)
        while let bar = try render.next() {
            if cancelled() { throw CancellationError() }
            meter.add(bar.left, bar.right)
            whole.add(bar.left, bar.right)
            if bar.place >= 0, parts.last?.place != bar.place { parts.append(Stretch(place: bar.place, from: frames, to: frames)) }
            var peak = 0.0
            for (side, sound) in [bar.left, bar.right].enumerated() {
                peak = max(peak, truePeak(tail[side] + sound))
                tail[side] = Array((tail[side] + sound).suffix(reach))
                clipped += sound.count { abs($0) >= 0.9999 }
            }
            top = max(top, peak)
            frames += bar.left.count
            if bar.place >= 0 {
                parts[parts.count - 1].to = frames
                parts[parts.count - 1].top = max(parts[parts.count - 1].top, peak)
                parts[parts.count - 1].balance.add(bar.left, bar.right)
            }
            for stem in bar.stems {
                if tracks[stem.name] == nil { order.append(stem.name) }
                var level = tracks[stem.name] ?? Level()
                for i in 0..<stem.left.count {
                    let l = Double(stem.left[i]), r = Double(stem.right[i]), m = max(abs(l), abs(r))
                    if m > 0.002 { level.energy += (l * l + r * r) / 2; level.count += 1 }
                    if m > level.top { level.top = m }
                }
                level.all += stem.left.count
                tracks[stem.name] = level
            }
        }
        func slices(_ from: Int, _ to: Int) -> Range<Int> { from / 4410..<max(from / 4410 + 1, to / 4410) }
        return Measurements(
            seconds: rounded(Double(frames) / soundRate), loudnessLUFS: meter.loudness().map { rounded($0) }, truePeakDB: decibels(top),
            clippedSamples: clipped, balancePercent: whole.shares, width: whole.width,
            parts: parts.map { part in
                Part(
                    place: part.place + 1, name: report.sections[report.order[part.place]].name, startSeconds: rounded(Double(part.from) / soundRate),
                    seconds: rounded(Double(part.to - part.from) / soundRate), loudnessLUFS: meter.loudness(slices(part.from, part.to)).map { rounded($0) },
                    peakDB: decibels(part.top), balancePercent: part.balance.shares, width: part.balance.width)
            },
            tracks: order.compactMap { key in
                guard let level = tracks[key], level.count > 0 else { return nil }
                let name = Exporter.stemName(key, report).components(separatedBy: " - ")
                return Track(
                    part: name.first ?? "", track: name.dropFirst().joined(separator: " - "), levelDB: decibels((level.energy / Double(level.count)).squareRoot()),
                    peakDB: decibels(level.top), soundingPercent: rounded(100 * Double(level.count) / Double(level.all)))
            })
    }

    /// The seven places between two samples: windowed sincs that are 48 samples long.
    private static let reach = 48
    private static let between: [[Float]] = (1...7).map { step in
        let taps = (0..<reach).map { n -> Double in
            let x = Double(n - reach / 2 + 1) - Double(step) / 8, turn = .pi * x
            return sin(turn) / turn * (0.42 + 0.5 * cos(turn * 2 / Double(reach + 1)) + 0.08 * cos(turn * 4 / Double(reach + 1)))
        }
        return taps.map(Float.init)
    }
    private static func truePeak(_ sound: [Float]) -> Double {
        guard sound.count > reach else { return 0 }
        var top = Double(vDSP.maximumMagnitude(sound))
        for taps in between { top = max(top, Double(vDSP.maximumMagnitude(vDSP.convolve(sound, withKernel: taps)))) }
        return top
    }
}
