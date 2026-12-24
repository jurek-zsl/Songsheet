import Foundation

/// Where Songsheet keeps things. SONGSHEET_HOME moves all of it somewhere else, so that tests never touch real songs.
public enum Places {
    private static var test: URL? {
        ProcessInfo.processInfo.environment["SONGSHEET_HOME"].flatMap { $0.isEmpty ? nil : URL(filePath: $0, directoryHint: .isDirectory) }
    }
    public static var support: URL { test ?? URL.applicationSupportDirectory.appending(path: "Songsheet", directoryHint: .isDirectory) }
    static var settings: URL { support.appending(path: "settings.json") }
    static var socket: URL { support.appending(path: "app.sock") }
    public static var usualSongs: URL { (test ?? URL.musicDirectory).appending(path: test == nil ? "Songsheet" : "Songs", directoryHint: .isDirectory) }

    private struct Settings: Codable { var songs: String? }

    /// The songs folder. Claude and Codex can only reach songs in here, and songs that are open in the app.
    public static var songs: URL {
        get {
            guard let data = try? Data(contentsOf: settings), let path = (try? JSONDecoder().decode(Settings.self, from: data))?.songs else { return usualSongs }
            return URL(filePath: path, directoryHint: .isDirectory)
        }
        set {
            try? FileManager.default.createDirectory(at: support, withIntermediateDirectories: true)
            try? JSONEncoder().encode(Settings(songs: newValue.path)).write(to: settings, options: .atomic)
        }
    }
}

/// A song that comes with the app.
public struct Starter: Sendable, Identifiable, Hashable {
    public let name: String
    public let about: String
    public let text: String
    public let shelf: Shelf
    /// Where it stands in the list. The first number of the file's name says it.
    public enum Shelf: String, CaseIterable, Sendable {
        case small = "Start from one of these"
        case whole = "Listen to a whole song"
        case kinds = "Many kinds of music"
    }
    public var id: String { name }

    public static func on(_ shelf: Shelf) -> [Starter] { all.filter { $0.shelf == shelf } }

    public static let all: [Starter] = {
        let folder = Shipped.url("Starters")
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "song" }.sorted { $0.lastPathComponent < $1.lastPathComponent }.compactMap { url in
            // "10 Name.song" begins with "// what it is"; the tens are whole songs, and from 30 on come the kinds of music
            guard let all = try? String(contentsOf: url, encoding: .utf8), let cut = all.firstIndex(of: "\n"), all.hasPrefix("// ") else { return nil }
            let file = url.deletingPathExtension().lastPathComponent
            return Starter(name: String(file.dropFirst(3)), about: String(all[..<cut].dropFirst(3)), text: String(all[all.index(after: cut)...]), shelf: file.hasPrefix("1") ? .whole : file < "30" ? .small : .kinds)
        }
    }()
}
