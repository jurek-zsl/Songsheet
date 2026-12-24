import Foundation

/// The Model Context Protocol over standard input and output: one JSON message a line.
/// It knows the parts that a server with tools needs, and nothing of the songs; those are in MCPTools.
public final class MCPServer: @unchecked Sendable {
    static let versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
    private let tools = MCPTools()
    private let work = DispatchQueue(label: "songsheet.mcp")
    private let lock = NSLock()
    private var cancelled: Set<String> = []
    private let output: @Sendable (Data) -> Void

    public init(output: @escaping @Sendable (Data) -> Void) { self.output = output }

    /// Reads until the other side hangs up.
    public static func run() {
        signal(SIGPIPE, SIG_IGN)
        let out = FileHandle.standardOutput
        let server = MCPServer { try? out.write(contentsOf: $0) }
        while let line = readLine(strippingNewline: true) { server.take(line) }
        server.finish()
    }
    public func finish() { work.sync {} }

    private func send(_ message: [String: Any]) {
        var message = message
        message["jsonrpc"] = "2.0"
        guard let data = try? JSONSerialization.data(withJSONObject: message, options: [.withoutEscapingSlashes, .sortedKeys]) else { return }
        lock.withLock { output(data + [10]) }
    }
    private func fail(_ id: Any, _ code: Int, _ message: String) { send(["id": id, "error": ["code": code, "message": message]]) }

    public func take(_ line: String) {
        guard !line.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        guard let message = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else {
            return fail(NSNull(), -32700, "This is not JSON.")
        }
        guard let method = message["method"] as? String else { return }  // an answer; we never ask anything
        let given = message["params"] as? [String: Any] ?? [:]
        guard let id = message["id"], !(id is NSNull) else {
            if method == "notifications/cancelled", let which = given["requestId"] { _ = lock.withLock { cancelled.insert("\(which)") } }
            return
        }
        switch method {
        case "initialize":
            let asked = given["protocolVersion"] as? String ?? ""
            send(["id": id, "result": [
                "protocolVersion": Self.versions.contains(asked) ? asked : Self.versions[0],
                "capabilities": ["tools": [String: Any](), "resources": [String: Any]()],
                "serverInfo": ["name": "songsheet", "title": "Songsheet", "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0"],
                "instructions": MCPTools.instructions,
            ] as [String: Any]])
        case "ping": send(["id": id, "result": [String: Any]()])
        case "tools/list": send(["id": id, "result": ["tools": MCPTools.list]])
        case "resources/list": send(["id": id, "result": ["resources": [MCPTools.guideResource]]])
        case "resources/templates/list": send(["id": id, "result": ["resourceTemplates": [Any]()]])
        case "resources/read":
            guard given["uri"] as? String == MCPTools.guideResource["uri"] else { return fail(id, -32002, "There is no such resource.") }
            send(["id": id, "result": ["contents": [["uri": given["uri"]!, "mimeType": "text/markdown", "text": Shipped.guide()]]]])
        case "tools/call":
            let name = given["name"] as? String ?? ""
            guard MCPTools.list.contains(where: { $0["name"] as? String == name }) else { return fail(id, -32602, "There is no tool called \(name).") }
            let box = Box(id: id, arguments: given["arguments"] as? [String: Any] ?? [:]), key = "\(id)"
            work.async { [self] in
                let gone: () -> Bool = { self.lock.withLock { self.cancelled.contains(key) } }
                defer { _ = lock.withLock { cancelled.remove(key) } }
                if gone() { return }
                do {
                    let text = try tools.call(name, box.arguments, cancelled: gone)
                    send(["id": box.id, "result": ["content": [["type": "text", "text": text]], "isError": false] as [String: Any]])
                } catch is CancellationError {
                } catch {
                    send(["id": box.id, "result": ["content": [["type": "text", "text": error.localizedDescription]], "isError": true] as [String: Any]])
                }
            }
        default: fail(id, -32601, "\(method) is not known here.")
        }
    }
    private struct Box: @unchecked Sendable {
        let id: Any
        let arguments: [String: Any]
    }
}
