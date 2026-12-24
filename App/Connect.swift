import SongsheetCore
import SwiftUI

/// Claude Code or Codex: where it is, whether it knows Songsheet, and the commands that tell it.
nonisolated struct Helper: Sendable, Identifiable {
    enum Kind: String, Sendable { case claude, codex }
    let kind: Kind
    var id: String { kind.rawValue }
    var name: String { kind == .claude ? "Claude Code" : "Codex" }

    static let tool = Bundle.main.bundleURL.appending(path: "Contents/MacOS/noctave").path
    private static let folders = ["\(NSHomeDirectory())/.local/bin", "/opt/homebrew/bin", "/usr/local/bin", "\(NSHomeDirectory())/.claude/local", "\(NSHomeDirectory())/.npm-global/bin", "\(NSHomeDirectory())/.bun/bin", "\(NSHomeDirectory())/.volta/bin"]

    var program: String? { Self.folders.map { "\($0)/\(kind.rawValue)" }.first { FileManager.default.isExecutableFile(atPath: $0) } }

    var add: [String] { kind == .claude ? ["mcp", "add", "--scope", "user", "songsheet", "--", Self.tool, "mcp"] : ["mcp", "add", "songsheet", "--", Self.tool, "mcp"] }
    var remove: [String] { kind == .claude ? ["mcp", "remove", "--scope", "user", "songsheet"] : ["mcp", "remove", "songsheet"] }
    var command: String {
        ([kind.rawValue] + add).map { $0.contains(/[^\w@%+=:,.\/-]/) ? "'" + $0.replacing("'", with: "'\\''") + "'" : $0 }.joined(separator: " ")
    }

    /// The program that its settings name for Songsheet. Only reads, and only this one entry.
    var connected: String? {
        let home = ProcessInfo.processInfo.environment
        switch kind {
        case .claude:
            let file = home["CLAUDE_CONFIG_DIR"].map { $0 + "/.claude.json" } ?? NSHomeDirectory() + "/.claude.json"
            guard let data = FileManager.default.contents(atPath: file), let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                let entry = (all["mcpServers"] as? [String: Any])?["songsheet"] as? [String: Any]
            else { return nil }
            return entry["command"] as? String ?? ""
        case .codex:
            guard let text = try? String(contentsOfFile: (home["CODEX_HOME"] ?? NSHomeDirectory() + "/.codex") + "/config.toml", encoding: .utf8) else { return nil }
            guard let start = text.firstMatch(of: /(?m)^\[mcp_servers\.songsheet\]\s*$/) else { return nil }
            let rest = text[start.range.upperBound...], section = rest.firstRange(of: "\n[").map { rest[..<$0.lowerBound] } ?? rest
            return section.firstMatch(of: /(?m)^\s*command\s*=\s*"([^"]*)"/).map { String($0.1) } ?? ""
        }
    }

    func run(_ arguments: [String]) throws {
        guard let program else { throw SongError("\(name) was not found on this Mac.") }
        let process = Process(), pipe = Pipe()
        process.executableURL = URL(filePath: program)
        process.arguments = arguments
        var all = ProcessInfo.processInfo.environment
        all["PATH"] = (Self.folders + ["/usr/bin", "/bin", "/usr/sbin", "/sbin"]).joined(separator: ":")
        process.environment = all
        process.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = pipe
        process.standardError = pipe
        try process.run()
        let said = String(decoding: (try? pipe.fileHandleForReading.readToEnd()) ?? Data(), as: UTF8.self)
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { throw SongError(said.trimmingCharacters(in: .whitespacesAndNewlines).suffix(400).description) }
    }
    func connect() throws {
        if connected != nil { try run(remove) }
        try run(add)
    }
}

struct ConnectView: View {
    private var steady: Bool { ["/Applications/", NSHomeDirectory() + "/Applications/"].contains { Bundle.main.bundlePath.hasPrefix($0) } }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 5) {
                Text("Let Claude or Codex write music with you").font(.title2.bold())
                Text("They can read the Noctave guide, write songs, check and measure them, save sound files, and play songs here. They only reach your songs folder and songs you have open.")
                    .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
            if !steady {
                Label("Move Songsheet to your Applications folder first. If the app moves later, connect again.", systemImage: "exclamationmark.triangle")
                    .font(.callout).fixedSize(horizontal: false, vertical: true)
            }
            HelperCard(helper: Helper(kind: .claude))
            HelperCard(helper: Helper(kind: .codex))
            VStack(alignment: .leading, spacing: 6) {
                Text("Then ask for a song").font(.headline)
                Text("“Write a slow, warm song with Songsheet, and play it for me.”").textSelection(.enabled)
                Text("Claude writes new songs. Codex, when we tried it, would only change songs that are there, so ask it for that:").font(.callout).foregroundStyle(.secondary)
                Text("“With Songsheet, save a slower version of the starter Back Room with a different beat, and play it for me.”").textSelection(.enabled)
            }
            DisclosureGroup("Claude desktop app and other MCP clients") {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Add this to the client's settings file yourself. For the Claude desktop app: Settings, Developer, Edit Config.").foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                    Snippet(text: "{\n  \"mcpServers\": {\n    \"songsheet\": {\n      \"command\": \"\(Helper.tool)\",\n      \"args\": [\"mcp\"]\n    }\n  }\n}")
                }
                .padding(.top, 6)
            }
        }
        .padding(24)
        .frame(width: 580)
        .fixedSize(horizontal: false, vertical: true)
    }
}

private struct HelperCard: View {
    let helper: Helper
    @State private var connected: String?
    @State private var working = false
    @State private var problem: String?

    var body: some View {
        let found = helper.program != nil, right = connected == Helper.tool
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(helper.name).font(.headline)
                if connected != nil {
                    Label(right ? "Connected" : "Connected to another copy of Songsheet", systemImage: right ? "checkmark.circle.fill" : "exclamationmark.circle").foregroundStyle(right ? .green : .orange).font(.callout)
                } else if !found { Text("Not found on this Mac").font(.callout).foregroundStyle(.secondary) }
                Spacer()
                if working { ProgressView().controlSize(.small) }
                if connected != nil { Button("Disconnect") { change { try helper.run(helper.remove) } } }
                if !right { Button(connected == nil ? "Connect" : "Connect This Copy") { change { try helper.connect() } }.buttonStyle(.borderedProminent).disabled(!found) }
            }
            Text(found ? "Connect runs this command for you. You can also run it in Terminal yourself:" : "After you install it, run this in Terminal:").font(.callout).foregroundStyle(.secondary)
            Snippet(text: helper.command)
            if let problem { Text(problem).font(.callout).foregroundStyle(.red).textSelection(.enabled) }
        }
        .disabled(working)
        .padding(14)
        .background(.quaternary.opacity(0.4), in: .rect(cornerRadius: 10))
        .task { await look() }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in Task { await look() } }
    }
    private func look() async { connected = await Task.detached { [helper] in helper.connected }.value }
    private func change(_ body: @escaping @Sendable () throws -> Void) {
        (working, problem) = (true, nil)
        Task {
            let result = await Task.detached { Result { try body() } }.value
            if case .failure(let error) = result { problem = error.localizedDescription }
            await look()
            working = false
        }
    }
}

struct Snippet: View {
    let text: String
    @State private var copied = false
    var body: some View {
        HStack(alignment: .top) {
            Text(text).font(.callout.monospaced()).textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 8)
            Button(copied ? "Copied" : "Copy", systemImage: copied ? "checkmark" : "doc.on.doc") {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text, forType: .string)
                copied = true
                Task { try? await Task.sleep(for: .seconds(1.5)); copied = false }
            }
            .labelStyle(.iconOnly).buttonStyle(.borderless).help("Copy")
        }
        .padding(10)
        .background(.background, in: .rect(cornerRadius: 7))
        .overlay { RoundedRectangle(cornerRadius: 7).strokeBorder(.separator) }
    }
}
