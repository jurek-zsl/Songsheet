import SongsheetCore
import SwiftUI

extension AppDelegate { static var icon: NSImage { NSApp.applicationIconImage } }

struct WelcomeView: View {
    let open: () -> Void
    let connect: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            VStack(spacing: 6) {
                Spacer()
                Image(nsImage: AppDelegate.icon).resizable().frame(width: 112, height: 112).accessibilityHidden(true)
                Text("Songsheet").font(.largeTitle.bold())
                Text("Music you write as text").foregroundStyle(.secondary)
                Spacer()
                VStack(spacing: 8) {
                    wide("New Song", "square.and.pencil") { NSDocumentController.shared.newDocument(nil); open() }.buttonStyle(.borderedProminent)
                    wide("Open…", "folder") { NSDocumentController.shared.openDocument(nil) }
                    wide("Connect Claude or Codex…", "sparkles", connect)
                }
                .controlSize(.large)
            }
            .padding(28).frame(width: 290)
            Divider()
            ScrollView {
                VStack(alignment: .leading, spacing: 2) {
                    list("Start from one of these", Starter.all.filter { !$0.full })
                    list("Listen to a whole song", Starter.all.filter(\.full)).padding(.top, 14)
                }
                .padding(18)
            }
            .frame(width: 370)
            .background(.background.secondary)
        }
        .frame(height: 500)
        .ignoresSafeArea()
    }
    private func wide(_ title: String, _ image: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Label(title, systemImage: image).frame(maxWidth: .infinity) }
    }
    private func list(_ title: String, _ starters: [Starter]) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.headline).padding(.horizontal, 10).padding(.bottom, 4)
            ForEach(starters) { starter in StarterRow(starter: starter) { SongDocument.start(from: starter); open() } }
        }
    }
}

private struct StarterRow: View {
    let starter: Starter
    let action: () -> Void
    @State private var over = false
    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 1) {
                Text(starter.name).fontWeight(.medium)
                Text(starter.about).font(.callout).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 10).padding(.vertical, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(over ? AnyShapeStyle(.quaternary) : AnyShapeStyle(.clear), in: .rect(cornerRadius: 7))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .onHover { over = $0 }
    }
}

struct SettingsView: View {
    let connect: () -> Void
    @State private var songs = Places.songs
    private var look = Look.shared

    init(connect: @escaping () -> Void) { self.connect = connect }

    var body: some View {
        Form {
            Section {
                LabeledContent("Songs folder") {
                    HStack {
                        Text((songs.path as NSString).abbreviatingWithTildeInPath).foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
                        Button("Choose…", action: choose)
                    }
                }
            } footer: { Text("Claude and Codex can only reach songs in this folder, and songs you have open.").font(.callout).foregroundStyle(.secondary) }
            Section {
                Stepper(value: Binding { look.size } set: { look.size = $0 }, in: 9...32) { LabeledContent("Text size", value: "\(Int(look.size)) points") }
                LabeledContent("Claude and Codex") { Button("Connect…", action: connect) }
            }
        }
        .formStyle(.grouped)
        .frame(width: 480)
        .fixedSize(horizontal: false, vertical: true)
    }
    private func choose() {
        let panel = NSOpenPanel()
        (panel.canChooseDirectories, panel.canChooseFiles, panel.canCreateDirectories) = (true, false, true)
        panel.directoryURL = songs
        panel.prompt = "Use This Folder"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        Places.songs = url
        songs = url
    }
}
