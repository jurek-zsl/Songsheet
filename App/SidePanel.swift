import SongsheetCore
import SwiftUI

struct SidePanel: View {
    let model: SongModel
    enum Page: String, CaseIterable { case mixer = "Mixer", beat = "Beat", sounds = "Sounds" }
    @AppStorage("page") private var page = Page.mixer

    var body: some View {
        VStack(spacing: 0) {
            Picker("Panel", selection: $page) { ForEach(Page.allCases, id: \.self) { Text($0.rawValue) } }
                .pickerStyle(.segmented).labelsHidden().padding(12)
            if page != .sounds, let section = model.section, !section.name.isEmpty {
                HStack(spacing: 6) {
                    Circle().fill(PartColor.of(model.part)).frame(width: 8, height: 8)
                    Text(section.name).fontWeight(.medium)
                    Spacer()
                    Text("\(section.bars) bars").foregroundStyle(.secondary)
                }
                .font(.callout).padding(.horizontal, 14).padding(.bottom, 8)
            }
            Divider()
            ScrollView {
                Group {
                    switch page {
                    case .mixer: MixerView(model: model)
                    case .beat: BeatView(model: model)
                    case .sounds: SoundsView(model: model)
                    }
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

// MARK: mixer

struct MixerView: View {
    let model: SongModel
    @State private var open: Set<Reader.Holder> = []

    var body: some View {
        if !model.hasMusic {
            ContentUnavailableView("Nothing to Mix", systemImage: "slider.horizontal.3", description: Text("Write a line such as\npiano: C4 E4 G4"))
        } else {
            let all = Reader.shared.catalog
            VStack(alignment: .leading, spacing: 14) {
                ForEach(model.tracks) { track in
                    VStack(alignment: .leading, spacing: 6) {
                        row(track)
                        if open.contains(.track(track.id)) { Effects(model: model, holder: .track(track.id), set: track.knobs, specs: all.knobs) }
                    }
                }
                ForEach(model.section?.buses ?? [], id: \.name) { bus in
                    VStack(alignment: .leading, spacing: 6) {
                        opener(.bus(bus.name), "\(bus.name) bus")
                        KnobRow(model: model, holder: .bus(bus.name), word: "volume", knob: bus.knobs["volume"], spec: all.knobs["volume"]!, label: nil)
                        Meter(name: bus.name, playing: Conductor.shared.owner === model && Conductor.shared.bar?.section == model.part)
                        if open.contains(.bus(bus.name)) { Effects(model: model, holder: .bus(bus.name), set: bus.knobs, specs: all.knobs.filter { all.bus.contains($0.key) }) }
                    }
                }
                Divider()
                master("Master", .master, model.report.master, all.master)
                if let section = model.section, !section.name.isEmpty, !section.master.isEmpty { master("Master in \(section.name)", .part, section.master, all.master) }
            }
        }
    }

    private func opener(_ holder: Reader.Holder, _ name: String) -> some View {
        Button {
            withAnimation(.snappy(duration: 0.18)) { if open.remove(holder) == nil { open.insert(holder) } }
        } label: {
            HStack(spacing: 5) {
                Image(systemName: "chevron.right").font(.caption2.bold()).foregroundStyle(.secondary).rotationEffect(.degrees(open.contains(holder) ? 90 : 0))
                Text(name).fontWeight(.medium).lineLimit(1)
                Spacer(minLength: 0)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(name), effects")
    }

    private func row(_ track: Report.Track) -> some View {
        VStack(spacing: 3) {
            HStack(spacing: 6) {
                opener(.track(track.id), track.name)
                if track.shared, model.report.sections.count > 1 { Text("all parts").font(.caption).foregroundStyle(.secondary) }
                toggle("M", "Mute \(track.name)", on: track.mute, .orange) { model.put(.track(track.id), "mute", $0 ? .word : .nothing) }
                toggle("S", "Solo \(track.name)", on: track.solo, .blue) { model.put(.track(track.id), "solo", $0 ? .word : .nothing) }
            }
            KnobRow(model: model, holder: .track(track.id), word: "volume", knob: track.knobs["volume"], spec: Reader.shared.catalog.knobs["volume"]!, label: nil)
            Meter(name: track.meter, playing: !track.silent && Conductor.shared.owner === model && Conductor.shared.bar?.section == model.part)
        }
        .opacity(track.silent ? 0.5 : 1)
    }
    private func toggle(_ letter: String, _ about: String, on: Bool, _ color: Color, _ change: @escaping (Bool) -> Void) -> some View {
        Button { change(!on) } label: {
            Text(letter).font(.caption.bold()).frame(width: 22, height: 18)
                .foregroundStyle(on ? AnyShapeStyle(.white) : AnyShapeStyle(.secondary))
                .background(on ? AnyShapeStyle(color) : AnyShapeStyle(.quaternary), in: .rect(cornerRadius: 5))
        }
        .buttonStyle(.plain).help(about).accessibilityLabel(about).accessibilityAddTraits(on ? .isSelected : [])
    }
    private func master(_ name: String, _ holder: Reader.Holder, _ set: [String: Knob], _ specs: [String: Catalog.Spec]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            opener(holder, name)
            if open.contains(holder) { Effects(model: model, holder: holder, set: set, specs: specs) }
        }
    }
}

/// How loud a track is in the bar that sounds. The engine gives one number a bar, so it falls from there.
struct Meter: View {
    let name: String
    let playing: Bool
    var body: some View {
        TimelineView(.animation(paused: !playing)) { _ in
            let now = playing ? Conductor.shared.moment() : nil
            let level = now.map { min(1, ($0.bar.peaks[name] ?? 0).squareRoot()) * (1 - 0.8 * $0.through) } ?? 0
            GeometryReader { space in
                Capsule().fill(.quaternary)
                Capsule().fill(level > 0.9 ? Color.orange : Color.green).frame(width: space.size.width * level)
            }
        }
        .frame(height: 3)
        .accessibilityHidden(true)
    }
}

/// The effects that are on, and a menu with the others.
struct Effects: View {
    let model: SongModel
    let holder: Reader.Holder
    let set: [String: Knob]
    let specs: [String: Catalog.Spec]

    var body: some View {
        let on = set.keys.filter { $0 != "volume" || !isTrack }.sorted()
        VStack(alignment: .leading, spacing: 6) {
            ForEach(on, id: \.self) { word in
                if let spec = specs[word] { KnobRow(model: model, holder: holder, word: word, knob: set[word], spec: spec, label: word) }
            }
            Menu("Add Effect") {
                ForEach(specs.keys.filter { set[$0] == nil && ($0 != "volume" || !isTrack) }.sorted(), id: \.self) { word in
                    Button {
                        model.put(holder, word, .number(Self.first(word, specs[word]!)))
                    } label: {
                        Text(word)
                        Text(specs[word]!.about)
                    }
                }
            }
            .menuStyle(.button).buttonStyle(.bordered).controlSize(.small).fixedSize()
        }
        .padding(.leading, 15).padding(.vertical, 2)
    }
    private var isTrack: Bool { switch holder { case .track, .bus: true; default: false } }
    /// Something that can be heard, to start from.
    private static func first(_ word: String, _ spec: Catalog.Spec) -> String {
        if spec.isRate { return word == "gate" ? "1/16" : word == "time" ? "3/16" : "1/8" }
        return ["cut": "2000", "lowcut": "200", "volume": "80", "width": "150", "pan": "-30", "attack": "20", "release": "300", "transpose": "12", "slices": "8", "res": "40", "space": "60", "repeats": "60", "loud": "40", "deep": "4", "mid": "-4", "bright": "4", "vibrato": "40", "dynamics": "80", "late": "15"][word] ?? "30"
    }
}

/// One number: a slider, and the number itself, which also takes a move such as 200>4000.
struct KnobRow: View {
    let model: SongModel
    let holder: Reader.Holder
    let word: String
    let knob: Knob?
    let spec: Catalog.Spec
    let label: String?
    @State private var dragged: Double?
    @State private var typed = ""
    @FocusState private var typing: Bool

    private var isLog: Bool { ["cut", "lowcut", "attack", "release"].contains(word) }
    private var low: Double { isLog ? log(max(1, spec.low)) : spec.low }
    private var high: Double { isLog ? log(spec.high) : spec.high }
    private var value: Double { dragged ?? min(high, max(low, isLog ? log(max(1, knob?.to ?? spec.usual)) : knob?.to ?? spec.usual)) }
    private func number(_ x: Double) -> String {
        guard isLog else { return String(Int(x.rounded())) }
        let hertz = exp(x), step = pow(10, max(0, floor(log10(hertz)) - 1))
        return String(Int(min(spec.high, max(spec.low, (hertz / step).rounded() * step))))
    }

    var body: some View {
        HStack(spacing: 8) {
            if let label { Text(label).font(.callout).frame(width: 68, alignment: .leading).help(spec.about) }
            if spec.isRate {
                Picker(word, selection: Binding { knob?.text ?? "" } set: { model.put(holder, word, .number($0)) }) {
                    if let text = knob?.text, !Reader.shared.catalog.rates.contains(text) { Text(text).tag(text) }
                    ForEach(Reader.shared.catalog.rates, id: \.self) { Text($0).tag($0) }
                }
                .labelsHidden().controlSize(.small)
                Spacer(minLength: 0)
            } else {
                Slider(value: Binding { value } set: { dragged = $0 }, in: low...high) { editing in
                    guard !editing, let x = dragged else { return }
                    dragged = nil
                    let text = number(x)
                    if label == nil, Double(text) == spec.usual { model.put(holder, word, .nothing) } else if text != knob?.text { model.put(holder, word, .number(text)) }
                }
                .controlSize(.mini)
                .accessibilityLabel(label ?? word)
                TextField(word, text: $typed)
                    .textFieldStyle(.plain).multilineTextAlignment(.trailing).font(.caption.monospacedDigit()).frame(width: knob?.moves == true ? 74 : 38)
                    .focused($typing)
                    .onSubmit { typing = false }
                    .onChange(of: typing) { if !typing, typed != shown { model.put(holder, word, .number(typed)); typed = shown } }
                    .onChange(of: shown, initial: true) { typed = shown }
                    .help("Type a number, or a move such as \(isLog ? "200>4000" : "20>80")")
            }
            if label != nil {
                Button("Remove \(word)", systemImage: "xmark.circle.fill") { model.put(holder, word, .nothing) }
                    .labelStyle(.iconOnly).buttonStyle(.plain).foregroundStyle(.tertiary).help("Take \(word) away")
            }
        }
        .frame(minHeight: 18)
    }
    private var shown: String { dragged.map(number) ?? knob?.text ?? String(Int(spec.usual)) }
}

// MARK: beat

struct BeatView: View {
    let model: SongModel
    @State private var chosen = 0

    var body: some View {
        let bars = max(1, model.section?.bars ?? 1), conductor = Conductor.shared
        let playing = conductor.owner === model && conductor.bar?.section == model.part ? conductor.bar?.bar : nil
        let bar = min(chosen, bars - 1), named = model.tracks.contains { $0.sound == "drums" && $0.drum == nil }, rows = Reader.shared.beat(model.text, part: model.part, bar: bar)
        VStack(alignment: .leading, spacing: 14) {
            if bars > 1 {
                HStack {
                    Text("Bar")
                    Stepper(value: Binding { bar + 1 } set: { chosen = $0 - 1 }, in: 1...bars) { Text("\(bar + 1) of \(bars)").monospacedDigit() }
                    Spacer()
                }
            }
            ForEach(rows) { row in
                if let track = model.report.track(row.id) { grid(row, track, bar, playing: playing == bar) }
            }
            if rows.isEmpty, !named { Text("No drums in this part yet.").foregroundStyle(.secondary) }
            if named { Text("The drums line has its hits written by name, so change that one in the text.").font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
            let used = Set(rows.compactMap { model.report.track($0.id)?.drum })
            Menu("Add Drum") {
                ForEach(Reader.shared.catalog.drums.filter { $0.value == 1 && !used.contains($0.key) }.keys.sorted(), id: \.self) { drum in
                    Button(drum) { model.add(drum: drum) }
                }
            }
            .menuStyle(.button).buttonStyle(.bordered).controlSize(.small).fixedSize()
            Text("Click a step to turn it on, make it loud, make it soft, and turn it off again.").font(.caption).foregroundStyle(.secondary)
        }
    }

    private func grid(_ row: BeatRow, _ track: Report.Track, _ bar: Int, playing: Bool) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(track.name).fontWeight(.medium)
                if row.bars > 1, row.bars < (model.section?.bars ?? 1) { Text("bar \(bar % row.bars + 1) of its \(row.bars)").font(.caption).foregroundStyle(.secondary) }
                Spacer()
                if let cells = row.cells, cells.count < 32 {
                    Button("Finer") { model.step(track: row.id, bar: bar, .finer) }.buttonStyle(.borderless).controlSize(.small).help("Twice as many steps")
                }
            }
            if let cells = row.cells {
                let beats = model.section?.beats ?? 4
                HStack(spacing: 2) {
                    ForEach(Array(cells.enumerated()), id: \.offset) { n, sign in
                        Button { model.step(track: row.id, bar: bar, .next(n)) } label: {
                            RoundedRectangle(cornerRadius: 3).fill(color(sign, pulse: Int(Double(n) * beats / Double(cells.count)) % 2 == 0)).frame(height: 24)
                                .overlay { if sign.count > 1 { Text(sign.dropFirst(2)).font(.system(size: 9, weight: .bold)).foregroundStyle(.white) } }
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("\(track.name) step \(n + 1), \(said(sign))")
                    }
                }
                .overlay {
                    if playing {
                        TimelineView(.animation) { _ in
                            GeometryReader { space in
                                Rectangle().fill(.primary).frame(width: 1.5).offset(x: space.size.width * (Conductor.shared.moment()?.through ?? 0))
                            }
                        }
                        .allowsHitTesting(false)
                    }
                }
            } else {
                HStack {
                    Text("Written with other steps here.").font(.callout).foregroundStyle(.secondary)
                    Spacer()
                    Button("Make It a Grid") { model.step(track: row.id, bar: bar, .grid) }.controlSize(.small)
                }
            }
        }
    }
    private func color(_ sign: String, pulse: Bool) -> AnyShapeStyle {
        switch sign.first {
        case "X": AnyShapeStyle(Color(nsColor: Ink.section.color))
        case "x": AnyShapeStyle(Color.accentColor)
        case "o": AnyShapeStyle(Color.accentColor.opacity(0.45))
        default: AnyShapeStyle(.primary.opacity(pulse ? 0.14 : 0.07))
        }
    }
    private func said(_ sign: String) -> String { ["X": "loud", "x": "on", "o": "soft"][String(sign.prefix(1))] ?? "off" }
}

// MARK: sounds

struct SoundsView: View {
    let model: SongModel
    var body: some View {
        let all = Reader.shared.catalog
        VStack(alignment: .leading, spacing: 16) {
            Text("Click a name to hear it, + to put it in this part.").font(.caption).foregroundStyle(.secondary)
            if !model.report.own.isEmpty { group("Made in This Song", model.report.own) { _ in "Your own sound" } }
            ForEach(all.groups) { part in group(part.name, part.sounds) { all.sounds[$0] ?? "" } }
            group("Cut-up Drum Loop", ["chop"]) { all.sounds[$0] ?? "" }
            group("Drums", all.drums.filter { $0.value == 1 }.keys.sorted()) { _ in "Drum" }
            group("Effects That Fill Their Step", all.drums.filter { $0.value == 2 }.keys.sorted()) { _ in "Lasts as long as its step" }
            VStack(alignment: .leading, spacing: 6) {
                Text("Drum Kits").font(.headline)
                Text("Write one after a drum, such as kick 909.").font(.caption).foregroundStyle(.secondary)
                Flow { ForEach(all.kits.keys.sorted(), id: \.self) { kit in Button(kit) { Conductor.shared.hear("", kit: kit, in: model) }.help(all.kits[kit] ?? "") } }
            }
        }
        .controlSize(.small)
    }
    private func group(_ title: String, _ sounds: [String], _ about: @escaping (String) -> String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.headline)
            Flow {
                ForEach(sounds, id: \.self) { sound in
                    HStack(spacing: 0) {
                        Button { Conductor.shared.hear(sound, in: model) } label: { Text(sound).padding(.leading, 9).padding(.trailing, 6).frame(maxHeight: .infinity).contentShape(.rect) }
                            .help(about(sound) + ". Click to hear it.").accessibilityLabel("Hear \(sound)")
                        Divider().frame(height: 12)
                        Button { model.add(sound: sound) } label: { Image(systemName: "plus").font(.caption2.bold()).foregroundStyle(.secondary).padding(.horizontal, 7).frame(maxHeight: .infinity).contentShape(.rect) }
                            .help("Put a line for it in this part").accessibilityLabel("Add \(sound)")
                    }
                    .buttonStyle(.plain).frame(height: 24).background(.quaternary.opacity(0.6), in: .rect(cornerRadius: 6))
                }
            }
        }
    }
}

/// Puts things beside each other, and goes on in the next row when there is no more room.
struct Flow: Layout {
    var gap = 5.0
    private func rows(_ width: Double, _ views: Subviews) -> (places: [CGPoint], size: CGSize) {
        var places: [CGPoint] = [], x = 0.0, y = 0.0, tall = 0.0, wide = 0.0
        for view in views {
            let size = view.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width { (x, y, tall) = (0, y + tall + gap, 0) }
            places.append(CGPoint(x: x, y: y))
            x += size.width + gap
            tall = max(tall, size.height)
            wide = max(wide, x - gap)
        }
        return (places, CGSize(width: wide, height: y + tall))
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { rows(proposal.width ?? .infinity, subviews).size }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (view, place) in zip(subviews, rows(bounds.width, subviews).places) { view.place(at: CGPoint(x: bounds.minX + place.x, y: bounds.minY + place.y), proposal: .unspecified) }
    }
}
