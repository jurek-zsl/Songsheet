import Foundation

/// The private line between the noctave tool and the running app: one JSON line there, one back, over a socket that only
/// this user can open.
public struct LinkRequest: Codable, Sendable {
    public enum Action: String, Codable, Sendable { case status, open, read, write, play, stop }
    public var action: Action
    public var path: String?
    public var text: String?
    /// The place in the play line to start from.
    public var place: Int?
    public var loop: Bool?
    public init(_ action: Action, path: String? = nil, text: String? = nil, place: Int? = nil, loop: Bool? = nil) {
        (self.action, self.path, self.text, self.place, self.loop) = (action, path, text, place, loop)
    }
}
public struct LinkReply: Codable, Sendable {
    public struct Playing: Codable, Sendable {
        public var song: String
        public var path: String?
        public var part: String
        public var bar: Int
        public var bars: Int
        public var looping: Bool
        public init(song: String, path: String?, part: String, bar: Int, bars: Int, looping: Bool) {
            (self.song, self.path, self.part, self.bar, self.bars, self.looping) = (song, path, part, bar, bars, looping)
        }
    }
    public var error: String?
    public var text: String?
    /// The files of the songs that are open in the app.
    public var open: [String]?
    public var playing: Playing?
    public init(error: String? = nil, text: String? = nil, open: [String]? = nil, playing: Playing? = nil) {
        (self.error, self.text, self.open, self.playing) = (error, text, open, playing)
    }
}

enum Socket {
    static func address(_ path: String) -> sockaddr_un? {
        var address = sockaddr_un()
        address.sun_family = sa_family_t(AF_UNIX)
        let bytes = Array(path.utf8)
        guard bytes.count < MemoryLayout.size(ofValue: address.sun_path) else { return nil }
        withUnsafeMutableBytes(of: &address.sun_path) { $0.copyBytes(from: bytes) }
        return address
    }
    static func with<Result>(_ address: sockaddr_un, _ body: (UnsafePointer<sockaddr>, socklen_t) -> Result) -> Result {
        withUnsafePointer(to: address) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { body($0, socklen_t(MemoryLayout<sockaddr_un>.size)) } }
    }
    static func make(wait seconds: Int) -> Int32 {
        let handle = socket(AF_UNIX, SOCK_STREAM, 0)
        var on: Int32 = 1, time = timeval(tv_sec: seconds, tv_usec: 0)
        setsockopt(handle, SOL_SOCKET, SO_NOSIGPIPE, &on, 4)
        setsockopt(handle, SOL_SOCKET, SO_RCVTIMEO, &time, socklen_t(MemoryLayout<timeval>.size))
        setsockopt(handle, SOL_SOCKET, SO_SNDTIMEO, &time, socklen_t(MemoryLayout<timeval>.size))
        return handle
    }
    static func send(_ handle: Int32, _ data: Data) -> Bool {
        data.withUnsafeBytes { bytes in
            var at = 0
            while at < bytes.count {
                let n = Darwin.write(handle, bytes.baseAddress! + at, bytes.count - at)
                if n <= 0 { return false }
                at += n
            }
            return true
        }
    }
    static func line(_ handle: Int32) -> Data? {
        var all = Data(), chunk = [UInt8](repeating: 0, count: 65536)
        while all.count < 1 << 26 {
            let n = Darwin.read(handle, &chunk, chunk.count)
            if n <= 0 { return nil }
            all.append(contentsOf: chunk[0..<n])
            if chunk[n - 1] == 10 { return all }
        }
        return nil
    }
}

/// The tool's end.
public enum AppLink {
    /// Asks the running app. Gives nil if the app is not running.
    public static func ask(_ request: LinkRequest) throws -> LinkReply? {
        guard let address = Socket.address(Places.socket.path) else { return nil }
        let handle = Socket.make(wait: 10)
        defer { close(handle) }
        guard Socket.with(address, { connect(handle, $0, $1) }) == 0 else { return nil }
        guard Socket.send(handle, try JSONEncoder().encode(request) + [10]), let answer = Socket.line(handle) else {
            throw SongError("The Songsheet app did not answer.")
        }
        let reply = try JSONDecoder().decode(LinkReply.self, from: answer)
        if let error = reply.error { throw SongError(error) }
        return reply
    }

    /// Asks the app, and starts it first if it is not running.
    static func askStarting(_ request: LinkRequest) throws -> LinkReply {
        if let reply = try ask(request) { return reply }
        let app = Bundle.main.bundleURL
        guard app.pathExtension == "app" else { throw SongError("The Songsheet app is not running.") }
        let open = Process()
        open.executableURL = URL(filePath: "/usr/bin/open")
        // tests have a home of their own
        let own = ProcessInfo.processInfo.environment.filter { $0.key.hasPrefix("SONGSHEET_") }.flatMap { ["--env", "\($0.key)=\($0.value)"] }
        open.arguments = ["-g"] + own + [app.path]
        open.standardOutput = FileHandle.nullDevice
        open.standardError = FileHandle.nullDevice
        try open.run()
        open.waitUntilExit()
        for _ in 0..<150 {
            usleep(100_000)
            if let reply = try ask(request) { return reply }
        }
        throw SongError("The Songsheet app could not be opened.")
    }
}

/// The app's end.
public final class AppLinkServer: @unchecked Sendable {
    private let source: DispatchSourceRead
    private let path: String

    /// Gives nil if another copy of the app is listening already.
    public init?(answer: @escaping @Sendable (LinkRequest) async -> LinkReply) {
        path = Places.socket.path
        guard let address = Socket.address(path) else { return nil }
        try? FileManager.default.createDirectory(at: Places.support, withIntermediateDirectories: true)
        let probe = Socket.make(wait: 1), taken = Socket.with(address) { connect(probe, $0, $1) } == 0
        close(probe)
        if taken { return nil }
        unlink(path)
        let handle = socket(AF_UNIX, SOCK_STREAM, 0), mask = umask(0o177)
        let bound = Socket.with(address) { bind(handle, $0, $1) } == 0
        umask(mask)
        guard bound, listen(handle, 8) == 0 else {
            close(handle)
            return nil
        }
        let work = DispatchQueue(label: "songsheet.link", attributes: .concurrent)
        source = DispatchSource.makeReadSource(fileDescriptor: handle, queue: work)
        source.setEventHandler {
            let caller = accept(handle, nil, nil)
            guard caller >= 0 else { return }
            var user: uid_t = 0, group: gid_t = 0, on: Int32 = 1, time = timeval(tv_sec: 5, tv_usec: 0)
            setsockopt(caller, SOL_SOCKET, SO_NOSIGPIPE, &on, 4)
            setsockopt(caller, SOL_SOCKET, SO_RCVTIMEO, &time, socklen_t(MemoryLayout<timeval>.size))
            guard getpeereid(caller, &user, &group) == 0, user == getuid() else { close(caller); return }
            work.async {
                guard let line = Socket.line(caller), let request = try? JSONDecoder().decode(LinkRequest.self, from: line) else { close(caller); return }
                Task {
                    let reply = await answer(request)
                    if let data = try? JSONEncoder().encode(reply) { _ = Socket.send(caller, data + [10]) }
                    close(caller)
                }
            }
        }
        source.setCancelHandler { close(handle) }
        source.resume()
    }
    public func stop() {
        source.cancel()
        unlink(path)
    }
}
