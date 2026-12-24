import SongsheetCore
import SwiftUI

/// The keyboard that is played by hand: a MIDI keyboard, or the one on the screen.
@Observable final class Hands {
    static let shared = Hands()

    private(set) var names: [String] = []
    private(set) var down: Set<Int> = []
    var sound = UserDefaults.standard.string(forKey: "handSound") ?? "piano" {
        didSet {
            UserDefaults.standard.set(sound, forKey: "handSound")
            load()
        }
    }
    /// Keys write notes where the cursor is.
    var writes = false
    @ObservationIgnored private weak var model: SongModel?
    @ObservationIgnored private var keyboards: Keyboards?
    @ObservationIgnored private let player = HandPlayer()
    @ObservationIgnored private var together: Set<Int> = []
    @ObservationIgnored private var loaded = ""

    func shown(_ on: Bool, for song: SongModel) {
        if on {
            model = song
            if keyboards == nil {
                keyboards = Keyboards(
                    heard: { key in DispatchQueue.main.async { MainActor.assumeIsolated { Hands.shared.key(key.note, force: key.force, host: key.host) } } },
                    changed: { names in DispatchQueue.main.async { MainActor.assumeIsolated { Hands.shared.connected(names) } } })
            }
            player.start()
            load()
        } else if model === song {
            for key in down { self.key(key, force: 0, host: nil) }
            model = nil
            writes = false
            keyboards = nil
            names = []
            player.stop()
        }
    }
    /// A keyboard that is pulled out can no longer say that its keys are up.
    private func connected(_ now: [String]) {
        if !names.allSatisfy(now.contains) {
            together = []
            for key in down { self.key(key, force: 0, host: nil) }
        }
        names = now
    }
    /// The window that is used now is the one that gets the notes.
    func use(_ song: SongModel) {
        guard song.keysShown, model !== song else { return }
        model = song
        load()
    }

    /// The sounds that keys can play, by their groups, and the song's own first.
    func choices(for song: SongModel) -> [(String, [String])] {
        let all = Reader.shared.catalog, own = song.report.ownSounds
        let known = all.groups.map { ($0.name, $0.sounds.filter { all.drums[$0] == nil && !["drums", "chop"].contains($0) && !all.hands.contains($0) }) }.filter { !$0.1.isEmpty }
        return (own.isEmpty ? [] : [("This Song", own)]) + known
    }

    private func load() {
        guard let model else { return }
        // the song's own sounds may have changed too
        let own = model.text.split(separator: "\n").filter { $0.hasPrefix("sound ") || $0.hasPrefix("sample ") }.joined(separator: "\n")
        guard loaded != sound + own else { return }
        loaded = sound + own
        let text = model.text, report = model.report, folder = model.folder, sound = sound, player = player
        Task.detached(priority: .userInitiated) { player.use(sound, of: text, materials: Conductor.shelf.open(report, beside: folder).materials) }
    }

    func key(_ note: Int, force: Int, host: UInt64?) {
        guard let model, (0..<128).contains(note) else { return }
        if force > 0 {
            if down.insert(note).inserted == false { player.release(note) }
            player.press(note, force: force)
            if writes { together.insert(note) }
        } else {
            guard down.remove(note) != nil else { return }
            player.release(note)
            // a chord is written when its last key is let go
            if writes, down.isEmpty, !together.isEmpty {
                model.editor.write(step: Exchange.step(Array(together)))
                together = []
            }
        }
        model.key(note, force: force, at: Conductor.shared.moment(at: host))
    }
}

struct KeysBar: View {
    @Bindable var model: SongModel
    @Bindable private var hands = Hands.shared
    @Environment(\.controlActiveState) private var active

    var body: some View {
        VStack(spacing: 8) {
            HStack(spacing: 12) {
                Picker("Sound", selection: $hands.sound) {
                    ForEach(hands.choices(for: model), id: \.0) { group in
                        Section(group.0) { ForEach(group.1, id: \.self) { Text($0).tag($0) } }
                    }
                }
                .fixedSize()
                Toggle("Write at Cursor", isOn: $hands.writes)
                    .help("Every key, or keys pressed together, becomes a step in the text where the cursor is")
                Button { model.toggleKeyTake() } label: {
                    Label(model.keyTake == nil ? "Record Keys" : "Stop", systemImage: model.keyTake == nil ? "record.circle" : "stop.circle.fill")
                }
                .tint(model.keyTake == nil ? nil : .red)
                .help("Plays this part once and writes what you play as a new line (⇧⌘R)")
                .disabled(!model.hasMusic)
                Spacer(minLength: 0)
                Text(hands.names.isEmpty ? "No MIDI keyboard connected" : hands.names.joined(separator: ", "))
                    .foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
            }
            .controlSize(.small)
            Piano(down: hands.down) { note, force in hands.key(note, force: force, host: nil) }
                .frame(height: 74)
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .background(.bar)
        .onChange(of: active, initial: true) { if active == .key { hands.use(model) } }
    }
}

/// Five octaves that can be played with the mouse; pressing lower on a key is louder.
struct Piano: View {
    let down: Set<Int>
    let press: (Int, Int) -> Void
    @State private var held: Int?
    private static let first = 36, whites = 36, steps = [0, 2, 4, 5, 7, 9, 11]

    private static func white(_ i: Int) -> Int { first + i / 7 * 12 + steps[i % 7] }
    /// The black key right of a white one, if there is one.
    private static func black(_ i: Int) -> Int? { [2, 6].contains(i % 7) || i == whites - 1 ? nil : white(i) + 1 }
    private static func key(at point: CGPoint, in size: CGSize) -> Int? {
        let wide = size.width / CGFloat(whites)
        guard size.width > 0, point.x >= 0, point.x < size.width, point.y >= 0, point.y <= size.height else { return nil }
        if point.y < size.height * 0.6 {
            let i = Int((point.x / wide).rounded()) - 1
            if i >= 0, abs(point.x - CGFloat(i + 1) * wide) < wide * 0.32, let key = black(i) { return key }
        }
        return white(min(whites - 1, Int(point.x / wide)))
    }

    var body: some View {
        GeometryReader { space in
            let size = space.size
            Canvas { draw, size in
                let wide = size.width / CGFloat(Self.whites)
                for i in 0..<Self.whites {
                    let key = Self.white(i), box = CGRect(x: CGFloat(i) * wide, y: 0, width: wide, height: size.height).insetBy(dx: 0.5, dy: 0)
                    let shape = UnevenRoundedRectangle(bottomLeadingRadius: 3, bottomTrailingRadius: 3).path(in: box)
                    draw.fill(shape, with: .color(down.contains(key) ? .accentColor : Color(white: 0.97)))
                    draw.stroke(shape, with: .color(.black.opacity(0.35)), lineWidth: 0.5)
                    if key % 12 == 0 {
                        draw.draw(Text("C\(key / 12 - 1)").font(.system(size: 9)).foregroundStyle(down.contains(key) ? .white : Color(white: 0.4)), at: CGPoint(x: box.midX, y: size.height - 8))
                    }
                }
                for i in 0..<Self.whites {
                    guard let key = Self.black(i) else { continue }
                    let box = CGRect(x: CGFloat(i + 1) * wide - wide * 0.32, y: 0, width: wide * 0.64, height: size.height * 0.6)
                    let shape = UnevenRoundedRectangle(bottomLeadingRadius: 2, bottomTrailingRadius: 2).path(in: box)
                    draw.fill(shape, with: .color(down.contains(key) ? .accentColor : Color(white: 0.13)))
                    draw.stroke(shape, with: .color(.black.opacity(0.6)), lineWidth: 0.5)
                }
            }
            .contentShape(.rect)
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { move in
                        let key = Self.key(at: move.location, in: size)
                        guard key != held else { return }
                        if let held { press(held, 0) }
                        held = key
                        if let key { press(key, 50 + Int(60 * min(1, max(0, move.location.y / size.height)))) }
                    }
                    .onEnded { _ in
                        if let held { press(held, 0) }
                        held = nil
                    })
        }
        .accessibilityElement()
        .accessibilityLabel("Piano keyboard")
    }
}
