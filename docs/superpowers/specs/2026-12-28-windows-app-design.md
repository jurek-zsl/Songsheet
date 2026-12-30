# Songsheet for Windows: design

Status: approved on 2026-12-28. Nothing is built yet.

Marks used below: **[you]** was decided by the owner, **[call]** is a choice made while writing this and can be changed.

## Why

Songsheet only runs on a Mac. A native Windows app lets people without one write, play and share the same songs. (The reason is our reading; the owner has not said it in these words.)

## Goals

- A native Windows app, separate from the Mac app. **[you]**
- WinUI 3. **[you]**
- The same `.song` files, language and sound as on the Mac.
- Playback without gaps, also for the heaviest starter songs.
- Claude and Codex can work with it as they do on the Mac.

## Not goals

- Changing the Mac app or the engine's sound.
- Linux. It is wanted **[you]**, and is a project of its own after this one. The core below has no window code, so Linux can reuse much of it.
- A Microsoft Store release, automatic updates, accounts or tracking.

## What would make it a failure

- Music that stutters.
- A second copy of the engine that slowly drifts away from the first.
- An app that feels like a web page or like a Mac app in a Windows frame.

## Approaches

| | For | Against |
| --- | --- | --- |
| One Electron app for Windows and Linux | Least work, V8 built in | Not native. Roughly 100 MB |
| Native with WPF | AvalonEdit, a proven editor | Older toolkit |
| **Native with WinUI 3 — chosen [you]** | Microsoft's current toolkit, looks at home on Windows 11 | No editor for it is mature; see "The editor" |

## What was measured first

On an Apple M1 Mac, all 31 starter songs, the unchanged engine:

- **Speed in V8 (Node 26):** 26 to 140 times real time. The slowest single bar took 15% of its own length (Glass Hornet).
- **Same sound:** V8 against JavaScriptCore (through Bun, which stands in for the Mac app): 22 songs identical, 9 differ by at most -135 dBFS.
- **Windows line endings:** all 31 songs read the same with CRLF.
- **Windows paths:** `sample hit: C:\Users\me\loop.wav`, `sounds\kick one.wav` and `\\server\share\a.wav` are read correctly.

Nothing has been run on Windows yet.

## The pieces

```
Engine/  Starters/  docs/NOCTAVE.md     shared, unchanged
Windows/
  Songsheet.Core/     C#, nothing that needs Windows: engine, player, export, files, measuring, MCP
  Songsheet.Windows/  sound output and sound files, through WASAPI and Media Foundation
  Songsheet.App/      WinUI 3
  noctave/            command line tool and MCP server
  Tests/
  Songsheet.slnx
```

- C# on .NET 10, Windows App SDK, for x64 and ARM64. **[call]**
- Windows 11 is what is tested and promised. **[call]**
- `Engine/`, `Starters/` and the guide are copied into the build from where they are. There is never a second copy in the repository.
- A `.gitattributes` keeps LF in `Engine/`, `Starters/`, `Tests/` and `docs/`, so a checkout on Windows has the same bytes.

### Engine

ClearScript runs the JavaScript files in V8, with its just-in-time compiler. `Script` in C# does what `Core/Script.swift` does: loads the files, calls a method, turns an exception into words for people, and reads typed arrays without copying each number. One V8 engine belongs to one thread, as on the Mac.

### Player

Follows `Core/Player.swift`: one thread of its own makes bars ahead, keeps 2.5 times the slowest recent bar plus 0.25 s in reserve (at least 0.4 s), and works out notes of the coming bar in between. A changed song joins at the next bar that is not made yet.

- Output is WASAPI, shared mode, 44.1 kHz float, converted by Windows to what the device wants.
- What is heard now comes from the device's own clock, so lights match the sound.
- If the output device changes or goes away, playing goes on at the same place on the new one.
- Stopping fades out over about 70 ms, so there is no click.
- `SONGSHEET_SILENT=1` plays at volume 0, for tests.

### Files

- **Sound files:** Media Foundation reads wav, mp3, m4a and the others Windows knows, through sixteen bits as on the Mac. AIFF, which Windows does not read, is read by the NAudio library. **[call]** A file that cannot be read says so in the song, and the rest plays.
- **SoundFont and SFZ:** `SoundBank.swift` is ported, with its limits.
- **Export:** wav, separate tracks, MIDI, MusicXML and m4a. m4a is 192 kbit/s, which is expected to be the most the Windows encoder gives; the Mac uses 256.
- A file is made beside its target and moved when complete. A half-made file is never left behind.
- Songs are saved as UTF-8. A file keeps the line endings it came with; new ones get LF.

### Places

| | |
| --- | --- |
| Songs | `Music\Songsheet` |
| Settings, earlier versions, recovery | `%LOCALAPPDATA%\Songsheet` |
| For tests | `SONGSHEET_HOME` moves all of it |

### Claude and Codex

`noctave.exe mcp` has the same 14 tools with the same words, over stdin and stdout, always UTF-8 without a byte order mark.

It reaches the app through a named pipe that only the same Windows user can open. The messages are the same JSON lines as in `Core/AppLink.swift`.

The songs folder is a border, so paths are checked after links and junctions are followed, without regard to upper and lower case. Also refused:

- alternate data streams (`song.song:hidden`)
- device names (`CON`, `NUL`, `COM1`)
- names that end in a dot or a space

Windows has no version history like macOS, so the version before an edit always goes to `Earlier versions`.

The Connect window shows the exact command and runs it only on a click. It finds `claude` and `codex` as `.exe` or `.cmd`.

## The app

```
┌ ♪ │ Chrome Beach × │ Nerve Riot ×  + ──────────────── – □ × ┐
│ File  Edit  Song  View  Help                 Export   ▣   ⚙  │
│ ╭──────────────────────────────────────╮ ╭──────────────────╮ │
│ │  4  tempo 122                        │ │ Mixer Beat Sounds│ │
│ │ 14  [waves]                          │ │ ● waves   4 bars │ │
│ │ 15  kick 909: x x (x) x              │ │ kick 909    M  S │ │
│ │ 19  bas duck 60: . F2  ⟨no "bas"⟩    │ │ ────●──────  100 │ │
│ │ ⓧ Line 19: There is no sound…  Show  │ │ ▂▂▂▂             │ │
│ ╰──────────────────────────────────────╯ ╰──────────────────╯ │
│ ⏮ (▶) ⏭ ⟲   [shore ▓▓▓▓▓▓][waves ▓▓░░░░][waves ░░░░░░]  122  │
│             waves, bar 1 of 4               0:08 / 0:24  BPM  │
└───────────────────────────────────────────────────────────────┘
```

The look, approved from a drawing on 2026-12-28 **[you]**:

- The window is Mica, so the wallpaper's colours come through softly. Songs are tabs in the title bar, and the chosen tab and the menu row are one surface.
- The text and the side panel are two cards with round corners.
- **The player is at the bottom**, and the song is its seek bar: each part is a block as long as it lasts, fills while it plays, and is clicked to go there. This replaces the play buttons and the parts map at the top.
- The Windows accent colour is used for the play button, sliders and chosen things. Only parts, coloured words and lit notes have colours of our own, the same as on the Mac.
- Segoe UI Variable for the window, Cascadia Mono for songs, Segoe Fluent Icons for icons.

- Songs open as tabs in a window, as in Notepad. The Mac app prefers tabs too. **[call]**
- Light and dark follow Windows. Controls, menus and icons are the Windows ones, not copies of the Mac's.
- Everything can be reached by keyboard and has a name for Narrator.
- Shortcuts are the Mac's with Ctrl: Ctrl+Enter plays, Ctrl+Shift+Enter plays from this part, Ctrl+L loops, Ctrl+] and Ctrl+[ change part, Ctrl+/ comments.
- **Saving:** a song with a file saves itself shortly after a change, as on the Mac. A song without one is kept for recovery until it is saved or thrown away on purpose. **[call]**
- If another program changes an open file and there are no unsaved changes, the text is replaced, as one step that can be undone. If there are, the app asks.

### The editor

This is the biggest risk. It needs coloured words, marks under problems, the problem's text at the end of the line, a rounded box behind each sounding note many times a second, word wrap, undo in named steps, and input for other languages.

**Choice: WinUIEdit [call]**, which is Scintilla, the editor in Notepad++, inside a WinUI 3 control. Scintilla has each of these built in (container styling, indicators, end-of-line annotations). Its licence allows free use. The port calls itself not ready for production, and has open reports about touchpad scrolling, a drawing crash with very large areas, and the Chinese input window standing in the wrong place.

**It passed step 1** on 30 December; see `docs/WINDOWS-PROOF.md`. It is weak for screen readers, so the app adds what is missing: moving by word and line, finding text, and letters outside ASCII.

**The second choice was** TextControlBox, which is WinUI 3, MIT and active since 2023, with our own drawing for lights and problems. LoomEditor has the right functions, but it is under three months old and calls itself pre-alpha.

The app only talks to a small `ISongEditor` (text, change, colours, problems, lights, selection, scroll), so changing the editor stays in one place.

Scintilla counts bytes of UTF-8 and the engine counts UTF-16 units. One class converts between them and is tested with emoji, accents and CRLF.

## In the first version

Editor, parts map, mixer, beat grid, sounds list, guide, starters, playing and looping, your own sounds, scales, MIDI import, all exports, settings, Connect, the MCP server and the command line tool.

## In the second version

Recording from a microphone, the screen keyboard, MIDI keyboards, and writing down what is played. **[call]**

## Steps

1. **Proof, on the real PC.** Two small throwaway programs.
   - *Player:* Nerve Riot, Iron Weather, Glass Hornet and Lantern Moss, start to end. Passes with no gaps and no bar slower than half its length.
   - *Editor:* a long song with lights moving while someone types. Passes if typing stays smooth, nothing flickers, and marks stay in place with word wrap.
   - If the player fails, stop and come back to this design. If the editor fails, take the second choice.
2. **Core and `noctave.exe`:** check, measure, save, import, play, mcp.
3. **App:** tabs, editor, files, playing, problems, parts map.
4. **Panels:** mixer, beat, sounds, guide, starters, settings.
5. **Together with Claude and Codex:** pipe, live edits, Connect.
6. **Installer and release.**

Each step ends with something that runs on the PC.

## How it is checked

- **The engine:** the existing `Tests/js` tests in Node, on Windows.
- **The sound:** `noctave.exe` saves every track of all 31 songs, and Node makes the same from the same files. No sample may differ by more than one step of sixteen bits. `fingerprints.txt` stays the exact test for the Mac.
- **MCP:** `Tests/js/mcp.js` takes the path of the tool already. `app.js` gets a Windows way to find and end the app.
- **Core:** the cases of `CoreTests.swift` in C#, and the Windows path cases above.
- **Playing:** every song from start to end at volume 0, counting gaps; changing and unplugging the output.
- **By eye, on the PC:** light and dark, 100 to 200% scaling, two screens, touchpad, Narrator.
- GitHub Actions on Windows builds x64 and ARM64 and runs what needs no sound device.

ARM64 is built, but not tested on a real machine unless one turns up. The README will say so.

## Installing

- One installer for each processor type, made with Inno Setup, for the current user and without administrator rights. It includes .NET and the Windows App SDK. Roughly 60 to 90 MB, to be measured in step 1. **[call]**
- It opens `.song` files with Songsheet, and puts `noctave.exe` in a place that does not change with updates, so that Claude and Codex keep finding it.
- Without a signing certificate, Windows warns people before the first start. An unsigned MSIX package cannot be installed normally at all, which is why this is an ordinary installer. Whether to buy a certificate is decided at step 6.
- It is released on the same GitHub page, with the same version number as the engine it contains.

## Left to the builder

The layout of classes in the app, exact spacing and icons, and how recovery files are named.

## Needed from the owner

- The Windows 11 PC, with a Claude session on it that this one can reach, for step 1 onward. It needs Git, Node, the .NET 10 SDK and probably the Visual Studio Build Tools. Nothing is installed without asking.
- Someone who listens. The Mac version was only measured, never heard by its tests.
