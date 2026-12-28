import SongsheetCore
import SwiftUI

struct SongWindow: View {
    @Bindable var model: SongModel

    var body: some View {
        VStack(spacing: 0) {
            if model.hasMusic {
                PartsMap(model: model)
                Divider()
            }
            Editor(model: model, size: Look.shared.size)
            if !model.problems.isEmpty { ProblemBar(model: model) }
            if let message = model.message { MessageBar(message: message) { model.message = nil } }
            if let take = model.take { RecordingBar(take: take) { model.stopRecording() } }
            if model.keysShown {
                Divider()
                KeysBar(model: model)
            }
            if let done = model.saving {
                HStack {
                    Text("Saving")
                    ProgressView(value: done)
                    Button("Cancel") { model.cancelExport() }
                }
                .padding(.horizontal, 14).padding(.vertical, 8).background(.bar)
            }
        }
        .inspector(isPresented: $model.panelShown) {
            SidePanel(model: model).inspectorColumnWidth(min: 270, ideal: 320, max: 460)
        }
        .frame(minWidth: 620, minHeight: 380)
        .toolbar { tools }
    }

    @ToolbarContentBuilder private var tools: some ToolbarContent {
        ToolbarItem(placement: .navigation) {
            Button { model.togglePlay() } label: {
                Label(model.isPlaying ? "Stop" : "Play", systemImage: model.isPlaying ? "stop.fill" : "play.fill")
            }
            .help(model.isPlaying ? "Stop (⌘↩)" : "Play (⌘↩)")
            .disabled(!model.hasMusic && !model.isPlaying)
        }
        ToolbarItem(placement: .navigation) {
            Toggle(isOn: Binding { model.loop != nil } set: { model.setLoop($0) }) { Label("Loop", systemImage: "repeat") }
                .help("Play only this part, again and again (⌘L)")
                .disabled(!model.hasMusic)
        }
        ToolbarItem(placement: .navigation) {
            Button { model.toggleRecording() } label: { Label(model.take == nil ? "Record" : "Stop Recording", systemImage: model.take == nil ? "mic" : "stop.circle.fill") }
                .help(model.take == nil ? "Record yourself while the song plays from this part (⌘R)" : "Stop recording (⌘R)")
                .tint(model.take == nil ? nil : .red)
        }
        ToolbarItem(placement: .navigation) {
            Toggle(isOn: $model.keysShown) { Label("Keyboard", systemImage: "pianokeys") }.help("Play and write notes with a MIDI keyboard or the mouse (⌘K)")
        }
        ToolbarItem { TempoControl(model: model).disabled(!model.hasMusic) }
        ToolbarItem {
            Menu {
                Button("Music File (m4a)…") { model.document?.export(.m4a) }
                Button("Full Quality (wav)…") { model.document?.export(.wav) }
                Button("Loop of This Part (wav)…") { model.document?.export(.loop) }
                Button("Separate Tracks…") { model.document?.export(.tracks) }
                Divider()
                Button("MIDI File…") { model.document?.export(.mid) }
                Button("Sheet Music (MusicXML)…") { model.document?.export(.musicxml) }
            } label: { Label("Export", systemImage: "square.and.arrow.up") }
            .help("Save as a sound, MIDI or sheet music file")
            .disabled(!model.hasMusic || model.saving != nil)
        }
        ToolbarItem {
            Button { model.panelShown.toggle() } label: { Label("Side Panel", systemImage: "sidebar.trailing") }
                .help("Mixer, beat and sounds (⌥⌘0)")
        }
    }
}

struct TempoControl: View {
    let model: SongModel
    @State private var shown = false
    var body: some View {
        let tempo = model.section?.tempo ?? model.report.tempo
        Button { shown.toggle() } label: {
            Text("\(tempo.formatted()) BPM").monospacedDigit().padding(.horizontal, 4)
        }
        .help("Beats a minute")
        .popover(isPresented: $shown, arrowEdge: .bottom) {
            HStack {
                Text("Tempo")
                TextField("Tempo", value: Binding { Int(tempo) } set: { model.setTempo($0) }, format: .number.grouping(.never)).frame(width: 52).labelsHidden()
                Stepper("Tempo", value: Binding { Int(tempo) } set: { model.setTempo($0) }, in: 30...300).labelsHidden()
            }
            .padding()
        }
    }
}

struct ProblemBar: View {
    let model: SongModel
    var body: some View {
        let problems = model.problems
        VStack(alignment: .leading, spacing: 4) {
            ForEach(Array(problems.prefix(3).enumerated()), id: \.offset) { _, problem in
                Button { model.show(problem) } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Color(nsColor: .problem)).accessibilityHidden(true)
                        Text("Line \(model.text.lineAndColumn(at: problem.start).line)").foregroundStyle(.secondary).monospacedDigit()
                        Text(problem.text).lineLimit(2).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            }
            if problems.count > 3 { Text("And \(problems.count - 3) more").foregroundStyle(.secondary).padding(.leading, 24) }
        }
        .font(.callout)
        .padding(.horizontal, 14).padding(.vertical, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
    }
}

struct RecordingBar: View {
    let take: SongModel.Take
    let stop: () -> Void
    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "record.circle.fill").foregroundStyle(.red)
            Text("Recording")
            Text(Duration.seconds(take.seconds).formatted(.time(pattern: .minuteSecond))).monospacedDigit().foregroundStyle(.secondary)
            // from silence at the left to -0 dB at the right; red where it is too loud
            let level = take.peak > 0 ? max(0, 1 + 20 * log10(Double(take.peak)) / 60) : 0
            Capsule().fill(.quaternary).frame(width: 160, height: 6)
                .overlay(alignment: .leading) { Capsule().fill(take.peak > 0.97 ? .red : .green).frame(width: 160 * min(1, level), height: 6) }
                .accessibilityLabel("Loudness").accessibilityValue("\(Int(level * 100)) percent")
            Text("Headphones keep the song out of the recording.").font(.callout).foregroundStyle(.secondary).lineLimit(1)
            Spacer()
            Button("Stop", action: stop)
        }
        .padding(.horizontal, 14).padding(.vertical, 8)
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
    }
}

struct MessageBar: View {
    let message: SongModel.Message
    let close: () -> Void
    var body: some View {
        HStack {
            Image(systemName: message.isError ? "exclamationmark.triangle.fill" : message.file == nil ? "info.circle" : "checkmark.circle.fill")
                .foregroundStyle(message.isError ? AnyShellStyle.problem : AnyShellStyle.good)
            Text(message.text).textSelection(.enabled)
            Spacer()
            if let file = message.file { Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([file]) } }
            Button("Close", systemImage: "xmark", action: close).labelStyle(.iconOnly).buttonStyle(.borderless)
        }
        .padding(.horizontal, 14).padding(.vertical, 8)
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
    }
}
private enum AnyShellStyle {
    static let problem = Color(nsColor: .problem), good = Color.green
}

/// The song as a row of blocks, each as wide as it is long in time.
struct PartsMap: View {
    let model: SongModel

    var body: some View {
        let report = model.report, bar = model.isPlaying ? Conductor.shared.bar : nil
        VStack(spacing: 5) {
            GeometryReader { space in
                let gap = 2.0, total = max(0.1, report.order.reduce(0) { $0 + report.sections[$1].seconds })
                let room = max(10, space.size.width - gap * Double(report.order.count - 1))
                HStack(spacing: gap) {
                    ForEach(Array(report.order.enumerated()), id: \.offset) { place, part in
                        block(place, part, playing: bar?.place == place).frame(width: max(3, room * report.sections[part].seconds / total))
                    }
                }
            }
            .frame(height: 34)
            HStack {
                if let bar { Text("\(bar.name.isEmpty ? "" : bar.name + ", ")bar \(bar.bar + 1) of \(bar.bars)") } else { Text(report.bars == 1 ? "1 bar" : "\(report.bars) bars") }
                Spacer()
                Text(Duration.seconds(report.seconds.rounded()).formatted(.time(pattern: .minuteSecond)))
            }
            .font(.caption).monospacedDigit().foregroundStyle(.secondary)
        }
        .padding(.horizontal, 14).padding(.top, 10).padding(.bottom, 7)
    }

    private func block(_ place: Int, _ part: Int, playing: Bool) -> some View {
        let section = model.report.sections[part], color = PartColor.of(part), name = section.name.isEmpty ? "Song" : section.name
        return Button { model.choose(place) } label: {
            ZStack(alignment: .leading) {
                color.opacity(playing ? 0.42 : 0.3)
                if playing {
                    TimelineView(.animation) { _ in
                        GeometryReader { space in
                            let now = Conductor.shared.moment()
                            color.frame(width: space.size.width * (now.map { (Double($0.bar.bar) + $0.through) / Double(max(1, $0.bar.bars)) } ?? 0))
                        }
                    }
                }
                Text(name).font(.caption).fontWeight(playing ? .semibold : .regular).lineLimit(1).padding(.horizontal, 6)
            }
            .clipShape(.rect(cornerRadius: 6))
            .overlay { if place == model.place, model.report.order.count > 1 { RoundedRectangle(cornerRadius: 6).strokeBorder(.primary.opacity(0.75), lineWidth: 1.5) } }
            .overlay(alignment: .topTrailing) { if model.loop == place { Image(systemName: "repeat").font(.system(size: 9, weight: .bold)).padding(4) } }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .help("\(name), \(section.bars) bars")
        .accessibilityLabel("\(name), part \(place + 1)")
        .contextMenu {
            Button("Play from Here") { model.play(from: place) }
            Button("Loop This Part") { model.choose(place); model.setLoop(true) }
        }
    }
}
