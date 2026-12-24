import Foundation
import JavaScriptCore

/// Something that went wrong, in words that can be shown to a person.
public struct SongError: LocalizedError, Sendable {
    public let message: String
    public init(_ message: String) { self.message = message }
    public var errorDescription: String? { message }
}

/// Files that come with the app: the engine, the starters and the language guide.
/// The app and the noctave tool sit in the same bundle, so both find them in the same place.
public enum Shipped {
    private final class Marker {}

    public static func url(_ name: String) -> URL {
        for bundle in [Bundle.main, Bundle(for: Marker.self)] {
            if let url = bundle.resourceURL?.appending(path: name), FileManager.default.fileExists(atPath: url.path) {
                return url
            }
        }
        return Bundle.main.bundleURL.appending(path: name)
    }

    public static func text(_ name: String) throws -> String {
        guard let text = try? String(contentsOf: url(name), encoding: .utf8) else {
            throw SongError("Songsheet is not complete: \(name) is missing. Install it again.")
        }
        return text
    }

    /// Noctave, explained. The same text is in docs/NOCTAVE.md, in the Help menu and behind the MCP guide tool.
    public static func guide() -> String { (try? text("NOCTAVE.md")) ?? "" }
}

/// One JavaScript world with a few of the engine's files in it. Use it from one thread at a time.
///
/// The engine needs the just-in-time compiler to be faster than the music, and macOS only gives that to programs
/// signed with the entitlement com.apple.security.cs.allow-jit. See docs/DESIGN.md.
final class Script {
    let context: JSContext
    let root: JSValue
    private var problem: String?

    init(files: [String], root name: String) throws {
        guard let context = JSContext() else { throw SongError("The sound engine could not start.") }
        self.context = context
        var failed: String?
        context.exceptionHandler = { _, error in failed = error?.toString() }
        for file in files {
            context.evaluateScript(try Shipped.text("Engine/\(file).js"), withSourceURL: URL(string: "\(file).js"))
        }
        guard let made = context.evaluateScript("\(name)()"), made.isObject, failed == nil else {
            throw SongError("The sound engine could not start. \(failed ?? "")")
        }
        root = made
        context.exceptionHandler = { [weak self] _, error in self?.problem = error?.toString() }
    }

    func call(_ object: JSValue, _ method: String, _ arguments: [Any] = []) throws -> JSValue {
        problem = nil
        let result = object.invokeMethod(method, withArguments: arguments)
        if let problem { throw SongError("The sound engine stopped: \(problem)") }
        guard let result else { throw SongError("The sound engine gave no answer.") }
        return result
    }

    /// Looks at the numbers of a typed array without copying them. They must not be kept.
    func look<Number, Result>(_ value: JSValue, as type: Number.Type, _ body: (UnsafeMutableBufferPointer<Number>) -> Result) -> Result {
        let raw = context.jsGlobalContextRef, ref = value.jsValueRef
        let count = JSObjectGetTypedArrayLength(raw, ref, nil)
        guard count > 0, let start = JSObjectGetTypedArrayBytesPtr(raw, ref, nil) else {
            return body(UnsafeMutableBufferPointer(start: nil, count: 0))
        }
        return withExtendedLifetime(value) {
            body(UnsafeMutableBufferPointer(start: start.assumingMemoryBound(to: Number.self), count: count))
        }
    }

    func floats(_ value: JSValue) -> [Float] { look(value, as: Float.self) { Array($0) } }

    /// The user's own recordings and scales, handed to the engine.
    func hand(_ materials: Materials) -> JSValue {
        let object = JSValue(newObjectIn: context)!
        object.setValue(materials.scales, forProperty: ".scl")
        for (name, wave) in materials.waves {
            let sides = [wave.left, wave.right].map { side -> JSValue in
                let array = context.objectForKeyedSubscript("Float32Array").construct(withArguments: [side.count])!
                look(array, as: Float.self) { target in _ = target.update(from: side) }
                return array
            }
            object.setValue(sides, forProperty: name)
        }
        return object
    }
}
