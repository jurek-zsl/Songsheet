import Foundation
import JavaScriptCore

public let soundRate = 44100.0

/// Makes a whole song, or one part of it, bar by bar, as fast as it goes. Use it from one thread.
/// With `looped` it is one round that can go round and round without a seam; the bars before that round are empty.
final class Render {
    struct Bar {
        let left: [Float]
        let right: [Float]
        /// The place in the play line, or -1 for what rings on after the end.
        let place: Int
        /// Each track before the shared reverb, echo and master, by the engine's name for it: "part/sound/number".
        let stems: [(name: String, left: [Float], right: [Float])]
    }
    let bars: Int
    private let script: Script
    private let whole: JSValue

    init(_ text: String, materials: Materials, place: Int? = nil, stems: Bool = false, looped: Bool = false) throws {
        script = try Script(files: ["tables", "reader", "instruments", "sound", "session"], root: "Studio")
        whole = try script.call(script.root, looped ? "Loop" : "Whole", [text, script.hand(materials), place ?? -1, stems])
        bars = Int(whole.forProperty("bars").toInt32())
        guard bars > 0 else { throw SongError("There is no music in this song yet.") }
    }

    func next() throws -> Bar? {
        try autoreleasepool {
            let bar = try script.call(whole, "next")
            guard bar.isObject else { return nil }
            let names = bar.forProperty("names").toArray() as? [String] ?? []
            let stems = bar.forProperty("stems")
            return Bar(
                left: script.floats(bar.forProperty("L")), right: script.floats(bar.forProperty("R")),
                place: Int(bar.forProperty("place").toInt32()),
                stems: names.map { name in
                    let pair = stems!.forProperty(name)!
                    return (name, script.floats(pair.atIndex(0)), script.floats(pair.atIndex(1)))
                })
        }
    }
}
