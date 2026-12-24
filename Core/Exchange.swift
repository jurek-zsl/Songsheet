import Foundation
import JavaScriptCore

/// Songs in and out: MIDI files both ways, MusicXML out, and what was played on a keyboard into a line of text.
public enum Exchange {
    private static func with<Result>(_ body: (Script) throws -> Result) throws -> Result {
        try body(Script(files: ["tables", "reader", "sheet", "midi"], root: "Trade"))
    }
    private static func bytes(_ data: Data, in script: Script) -> JSValue {
        let array = script.context.objectForKeyedSubscript("Uint8Array").construct(withArguments: [data.count])!
        script.look(array, as: UInt8.self) { target in _ = target.update(from: data) }
        return array
    }

    public static func midi(_ text: String, materials: Materials = .init()) throws -> Data {
        try with { script in
            let made = try script.call(script.root, "toMidi", [text, materials.scales])
            return script.look(made.forProperty("bytes"), as: UInt8.self) { Data($0) }
        }
    }
    public static func sheet(_ text: String, materials: Materials = .init(), title: String) throws -> Data {
        try with { script in
            Data((try script.call(script.root, "toXML", [text, materials.scales, title]).forProperty("text").toString() ?? "").utf8)
        }
    }

    /// A song made from a MIDI file, and what had to be left out, as sentences.
    public static func song(midi data: Data, name: String) throws -> (text: String, said: [String]) {
        guard data.count < 20_000_000 else { throw SongError("This MIDI file is too large.") }
        return try with { script in
            let made = try script.call(script.root, "fromMidi", [bytes(data, in: script), name])
            if let why = made.forProperty("why"), why.isString { throw SongError(why.toString()) }
            return (made.forProperty("text").toString(), made.forProperty("said").toArray() as? [String] ?? [])
        }
    }

    /// One key that was pressed and let go while a part was heard. Bars are counted from the start of the part.
    public struct Press: Sendable, Equatable {
        public var bar: Int, through: Double, endBar: Int, endThrough: Double, key: Int, force: Int
        public init(bar: Int, through: Double, endBar: Int, endThrough: Double, key: Int, force: Int) {
            (self.bar, self.through, self.endBar, self.endThrough, self.key, self.force) = (bar, through, endBar, endThrough, key, force)
        }
    }
    /// The line for what was played, or nothing.
    public static func line(_ text: String, part: Int, _ presses: [Press], sound: String) throws -> String {
        try with { script in
            let notes = presses.map { [Double($0.bar), $0.through, Double($0.endBar), $0.endThrough, Double($0.key), Double($0.force)] }
            return try script.call(script.root, "played", [text, part, notes, sound]).toString()
        }
    }
    /// Keys that were pressed together, as one step such as C4+E4+G4.
    public static func step(_ keys: [Int]) -> String {
        let names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
        return keys.sorted().map { names[$0 % 12] + String($0 / 12 - 1) }.joined(separator: "+")
    }
}
