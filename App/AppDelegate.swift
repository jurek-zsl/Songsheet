import SongsheetCore
import AppKit
import SwiftUI

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var link: AppLinkServer?
    private var windows: [String: NSWindow] = [:]

    func applicationWillFinishLaunching(_ notification: Notification) {
        _ = SongDocuments()  // the first one made is the shared one
        NSApp.mainMenu = MainMenu.build(self)
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        link = AppLinkServer { await Answers.answer($0) }
        // a window that was open last time, or a file that was clicked, may still be on its way
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [self] in
            if NSDocumentController.shared.documents.isEmpty, NSApp.isActive || !launchedForMusic { showWelcome(nil) }
        }
    }
    /// The noctave tool starts the app in the background to play something; then no welcome gets in the way.
    private var launchedForMusic: Bool { Conductor.shared.owner != nil }

    func applicationShouldOpenUntitledFile(_ sender: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if !hasVisibleWindows { showWelcome(nil) }
        return true
    }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        link?.stop()
        Conductor.shared.quit()
    }

    // MARK: windows that are not songs

    private func show(_ key: String, _ title: String, size: NSSize? = nil, _ view: some View) {
        if let window = windows[key] { return window.makeKeyAndOrderFront(nil) }
        let host = NSHostingController(rootView: view), window = NSWindow(contentViewController: host)
        window.title = title
        window.styleMask = size == nil ? [.titled, .closable] : [.titled, .closable, .miniaturizable, .resizable]
        if let size { window.setContentSize(size) }
        window.isReleasedWhenClosed = false
        window.isRestorable = false
        window.identifier = NSUserInterfaceItemIdentifier(key)
        window.center()
        windows[key] = window
        window.makeKeyAndOrderFront(nil)
    }
    @objc func showWelcome(_ sender: Any?) {
        show("welcome", "Welcome to Songsheet", WelcomeView(open: { [weak self] in self?.windows["welcome"]?.close() }, connect: { [weak self] in self?.showConnect(nil) }))
        windows["welcome"]?.titlebarAppearsTransparent = true
        windows["welcome"]?.titleVisibility = .hidden
    }
    @objc func showConnect(_ sender: Any?) { show("connect", "Connect Claude and Codex", ConnectView()) }
    @objc func showSettings(_ sender: Any?) { show("settings", "Settings", SettingsView(connect: { [weak self] in self?.showConnect(nil) })) }
    @objc func showGuide(_ sender: Any?) { show("guide", "Noctave Guide", size: NSSize(width: 780, height: 720), GuideView()) }

    @objc func newFromStarter(_ sender: NSMenuItem) {
        if let starter = Starter.all.first(where: { $0.name == sender.representedObject as? String }) { SongDocument.start(from: starter) }
    }
    @objc func showSongsFolder(_ sender: Any?) {
        try? FileManager.default.createDirectory(at: Places.songs, withIntermediateDirectories: true)
        NSWorkspace.shared.open(Places.songs)
    }
    @objc func biggerText(_ sender: Any?) { Look.shared.size = min(32, Look.shared.size + 1) }
    @objc func smallerText(_ sender: Any?) { Look.shared.size = max(9, Look.shared.size - 1) }
    @objc func usualText(_ sender: Any?) { Look.shared.size = Look.usual }
}

/// The size of the text in all song windows.
@Observable final class Look {
    static let shared = Look(), usual = 14.0
    var size: Double = UserDefaults.standard.object(forKey: "textSize") as? Double ?? usual {
        didSet { UserDefaults.standard.set(size, forKey: "textSize") }
    }
}

enum MainMenu {
    static func build(_ delegate: AppDelegate) -> NSMenu {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let menu = NSMenu(title: title), holder = NSMenuItem()
            menu.items = items
            holder.submenu = menu
            bar.addItem(holder)
            return menu
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ flags: NSEvent.ModifierFlags = .command, target: AnyObject? = nil, tag: Int = 0) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = flags
            item.target = target
            item.tag = tag
            return item
        }
        func sub(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
            let holder = NSMenuItem(title: title, action: nil, keyEquivalent: ""), menu = NSMenu(title: title)
            menu.items = items
            holder.submenu = menu
            return holder
        }
        let line = NSMenuItem.separator

        let services = NSMenu(title: "Services"), servicesItem = NSMenuItem(title: "Services", action: nil, keyEquivalent: "")
        servicesItem.submenu = services
        NSApp.servicesMenu = services
        _ = menu("Songsheet", [
            item("About Songsheet", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), line(),
            item("Settings…", #selector(AppDelegate.showSettings), ",", target: delegate),
            item("Connect Claude and Codex…", #selector(AppDelegate.showConnect), target: delegate), line(),
            servicesItem, line(),
            item("Hide Songsheet", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))), line(),
            item("Quit Songsheet", #selector(NSApplication.terminate(_:)), "q"),
        ])

        func starter(_ starter: Starter) -> NSMenuItem {
            let row = item(starter.name, #selector(AppDelegate.newFromStarter(_:)), target: delegate)
            row.representedObject = starter.name
            row.toolTip = starter.about
            return row
        }
        let starters = Starter.Shelf.allCases.flatMap { [NSMenuItem.sectionHeader(title: $0.rawValue)] + Starter.on($0).map(starter) }
        _ = menu("File", [
            item("New", #selector(NSDocumentController.newDocument(_:)), "n"), sub("New from Starter", starters),
            item("Open…", #selector(NSDocumentController.openDocument(_:)), "o"),  // AppKit adds Open Recent here
            item("Import MIDI File…", #selector(SongDocuments.importMIDI(_:)), "i", [.command, .shift]), line(),
            item("Close", #selector(NSWindow.performClose(_:)), "w"),
            item("Save…", #selector(NSDocument.save(_:)), "s"),
            item("Duplicate", #selector(NSDocument.duplicate(_:)), "s", [.command, .shift]),
            item("Rename…", #selector(NSDocument.rename(_:))), item("Move To…", #selector(NSDocument.move(_:))),
            item("Revert to Saved", #selector(NSDocument.revertToSaved(_:))), line(),
            sub("Export", [
                item("Music File (m4a)…", #selector(SongDocument.exportSong(_:)), "e", tag: 0),
                item("Full Quality (wav)…", #selector(SongDocument.exportSong(_:)), "e", [.command, .shift], tag: 1),
                item("Loop of This Part (wav)…", #selector(SongDocument.exportSong(_:)), tag: 5),
                item("Separate Tracks…", #selector(SongDocument.exportSong(_:)), tag: 2), line(),
                item("MIDI File…", #selector(SongDocument.exportSong(_:)), tag: 3), item("Sheet Music (MusicXML)…", #selector(SongDocument.exportSong(_:)), tag: 4),
            ]), line(),
            item("Show Songs Folder", #selector(AppDelegate.showSongsFolder), target: delegate),
        ])
        let find = { (title: String, key: String, flags: NSEvent.ModifierFlags, action: NSTextFinder.Action) in
            item(title, #selector(NSTextView.performFindPanelAction(_:)), key, flags, tag: action.rawValue)
        }
        _ = menu("Edit", [
            item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), line(),
            item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Delete", #selector(NSText.delete(_:))), item("Select All", #selector(NSText.selectAll(_:)), "a"), line(),
            item("Comment or Uncomment", #selector(SongTextView.toggleComment(_:)), "/"), line(),
            sub("Find", [
                find("Find…", "f", .command, .showFindInterface), find("Find and Replace…", "f", [.command, .option], .showReplaceInterface),
                find("Find Next", "g", .command, .nextMatch), find("Find Previous", "g", [.command, .shift], .previousMatch),
                find("Use Selection for Find", "e", [.command, .option], .setSearchString),
            ]),
        ])
        _ = menu("Song", [
            item("Play", #selector(SongDocument.togglePlay(_:)), "\r"),
            item("Play from This Part", #selector(SongDocument.playHere(_:)), "\r", [.command, .shift]),
            item("Loop This Part", #selector(SongDocument.toggleLoop(_:)), "l"), line(),
            item("Record", #selector(SongDocument.toggleRecording(_:)), "r"),
            item("Show Keyboard", #selector(SongDocument.toggleKeys(_:)), "k"), item("Record Keys", #selector(SongDocument.toggleKeyTake(_:)), "r", [.command, .shift]), line(),
            item("Next Part", #selector(SongDocument.nextPart(_:)), "]"), item("Previous Part", #selector(SongDocument.previousPart(_:)), "["), line(),
            item("Faster", #selector(SongDocument.faster(_:)), "+", [.command, .option]), item("Slower", #selector(SongDocument.slower(_:)), "-", [.command, .option]), line(),
            item("Next Problem", #selector(SongDocument.nextProblem(_:)), "'"),
        ])
        let bigger = item("Bigger", #selector(AppDelegate.biggerText), "+", target: delegate)
        _ = menu("View", [
            item("Show Side Panel", #selector(SongDocument.togglePanel(_:)), "0", [.command, .option]), line(),
            bigger, item("Smaller", #selector(AppDelegate.smallerText), "-", target: delegate), item("Actual Size", #selector(AppDelegate.usualText), "0", target: delegate), line(),
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        NSApp.windowsMenu = menu("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Zoom", #selector(NSWindow.performZoom(_:))), line(),
            item("Welcome to Songsheet", #selector(AppDelegate.showWelcome), target: delegate), line(),
            item("Bring All to Front", #selector(NSApplication.arrangeInFront(_:))),
        ])
        NSApp.helpMenu = menu("Help", [item("Noctave Guide", #selector(AppDelegate.showGuide), "?", target: delegate)])
        return bar
    }
}
