import SongsheetCore
import AppKit
import AVFoundation
import Observation

/// Only one song sounds at a time, whichever window it is in. This knows which, and keeps the lights in step with it.
@Observable final class Conductor {
    static let shared = Conductor()
    nonisolated static let shelf = SampleShelf()

    private(set) var owner: SongModel?
    /// The bar that sounds. It changes once a bar; for anything smoother ask `moment()`.
    private(set) var bar: Player.Bar?
    @ObservationIgnored private let player = Player()
    @ObservationIgnored private var timer: Timer?
    @ObservationIgnored private var taste: AVAudioPlayer?
    @ObservationIgnored private var tasting = 0
    @ObservationIgnored private var sent = 0

    private init() {
        player.failed = { why in
            Task { @MainActor in
                let was = Conductor.shared.owner
                Conductor.shared.stop()
                was?.message = .init(text: why, isError: true)
            }
        }
    }

    func moment(at host: UInt64? = nil) -> Player.Moment? { player.moment(at: host) }
    func firstHeard() -> UInt64? { player.firstHeard() }

    /// Where playing was started, for the moment before the first bar is heard.
    private(set) var began = 0

    func play(_ model: SongModel, from place: Int) {
        stop()
        taste?.stop()
        owner = model
        began = place
        hand(model) { player, song in player.play(song, from: place) }
        let timer = Timer(timeInterval: 1 / 40, repeats: true) { _ in MainActor.assumeIsolated { Conductor.shared.tick() } }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
    }
    func changed(_ model: SongModel) {
        guard owner === model else { return }
        hand(model) { player, song in player.change(song) }
    }
    func jump(_ model: SongModel, to place: Int) {
        guard owner === model else { return }
        hand(model) { player, song in player.change(song, jump: place) }
    }
    func stop() {
        guard let was = owner else { return }
        sent += 1
        timer?.invalidate()
        (timer, owner, bar) = (nil, nil, nil)
        player.stop()
        was.editor.light([])
        was.endKeyTake()
    }
    func quit() {
        stop()
        player.finish()
    }

    /// Sound files are opened off the main thread, and then the song goes to the player, the newest one last.
    private func hand(_ model: SongModel, _ body: @escaping (Player, Player.Song) -> Void) {
        sent += 1
        let mine = sent, report = model.report, folder = model.folder
        var song = Player.Song(text: model.text, version: model.revision, loop: model.loop)
        if !report.needsFiles { return body(player, song) }
        Task {
            song.materials = await Task.detached { Self.shelf.open(report, beside: folder).materials }.value
            if mine == sent, owner === model { body(player, song) }
        }
    }

    private func tick() {
        guard let owner, let moment = player.moment() else { return }
        if bar?.number != moment.bar.number {
            bar = moment.bar
            owner.follow(moment.bar.place)
            owner.keyTakeHeard(moment.bar)
        }
        let t = moment.through
        owner.editor.light(moment.bar.lights.filter { $0.from <= t && t < $0.to }.compactMap { owner.moved($0.range, from: moment.bar.version) })
    }

    /// Lets one sound or drum kit be heard.
    func hear(_ sound: String, kit: String = "", in model: SongModel) {
        tasting += 1
        let mine = tasting, text = Reader.shared.taste(model.text, sound: sound, kit: kit), folder = model.folder
        Task {
            let made = await Task.detached(priority: .userInitiated) { () -> Result<Data, Error> in
                Result {
                    let file = FileManager.default.temporaryDirectory.appending(path: "songsheet-\(UUID().uuidString).wav")
                    defer { try? FileManager.default.removeItem(at: file) }
                    let materials = Self.shelf.open(try Reader.shared.read(text), beside: folder).materials
                    return try Data(contentsOf: Exporter.save(text, materials: materials, as: .wav, to: file))
                }
            }.value
            guard mine == tasting else { return }
            do {
                taste = try AVAudioPlayer(data: made.get())
                taste?.volume = player.silent ? 0 : 1
                taste?.play()
            } catch { model.message = .init(text: "That sound could not be played. \(error.localizedDescription)", isError: true) }
        }
    }
}
