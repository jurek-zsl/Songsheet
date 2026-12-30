# How Songsheet is built

## The pieces

| Folder | What it is |
| --- | --- |
| `Engine/` | Noctave itself, in JavaScript: `tables.js` has the tunings, scales and rhythms, `reader.js` turns text into bars and notes, `instruments.js` and `sound.js` make the sound, `session.js` plays bar by bar, `pages.js` changes the text for the mixer and the beat grid, `midi.js` and `sheet.js` turn songs into MIDI and MusicXML, and MIDI into songs. |
| `Core/` | Swift around the engine: playing, saving, recording, measuring, SoundFonts and SFZ (`SoundBank`), MIDI keyboards (`Keys`), the MCP server. Used by the app and by the tool. |
| `App/` | The Mac app. AppKit documents and text editor, SwiftUI for the rest. |
| `Tool/` | `noctave`, the program for the Terminal, which is also the MCP server. It is shipped inside the app. |
| `Starters/` | The songs that come with the app. |

The Xcode project is made from `project.yml` with xcodegen.

## Why the engine is JavaScript

It began as a plugin, with a reader and a sound engine that were already tested. Songsheet runs the same code in JavaScriptCore, which is part of macOS. A second engine in Swift would have had to be proven equal and then kept equal; this way every song sounds the same, down to the last bit.

The question was speed. Measured with the heaviest song, Nerve Riot, on an Apple M1:

| | Speed | Slowest bar |
| --- | --- | --- |
| Without the just-in-time compiler | 2 times real time | took twice its own length: gaps |
| With it | 27 to 37 times real time | a tenth to a sixth of its length |

JavaScriptCore only has that compiler in a program with the entitlement `com.apple.security.cs.allow-jit`. Signing for this Mac only is enough for it. If you sign the app in another way, keep `App/Songsheet.entitlements`. Test bundles never have it, so the heavy tests use the `noctave` tool.

## Playing

One queue makes bars ahead of time and hands them to AVAudioEngine; the main thread never waits for it. It keeps two and a half times the slowest bar so far in reserve. In between it works out the notes of the coming bar one by one, so that long chords are never made in one go. When a song changes, bars that were already handed over still play, and the new text begins with the next bar that is made.

When the speakers or headphones change, macOS stops the audio engine. Songsheet opens it again at the place where it stopped.

## Claude, Codex and the app

`noctave mcp` speaks MCP over stdin and stdout, without any library. For playing and for open songs it talks to the app through a socket file that only the user can open. The app answers only for open songs and songs in the songs folder.

- Paths are checked after every link in them has been followed, also for files that do not exist yet.
- A new song never replaces a file.
- An edit is not marked as destructive, so clients may do it without asking. That is because the version before it is kept: in the app it can be undone, and for a closed song it goes into the version history of macOS (or, on disks without one, into `Earlier versions` in Songsheet's support folder).

## How it was checked

- `Scripts/test.sh`: the language, the guide's own examples, the panels, the MCP server, the app together with the server, and the Swift core.
- `Scripts/test.sh sound`: saves every track of all 31 songs and compares 690 files with `Tests/fingerprints.txt`. The 417 files of the first 18 songs came from the plugin's engine, so Noctave 2.0 sounds the same as 1.0, bit for bit.
- `Tests/js/same.js` compares the reader with the one of 1.0, on songs and on random text.
- `Tests/js/wild.js` throws nonsense at the reader: 12000 random texts and some made to be slow. None may take longer than a second. The first reader looped forever on `lead cut: C4`.
- `Tests/js/pieces.js` compares thirteen pieces with numbers worked out by hand; see [STYLES.md](STYLES.md). If you change the sound on purpose, make that file again with `Scripts/fingerprints.sh`.
- `Scripts/play-all.sh`: plays every song from start to end at volume 0 and compares each sample that comes out of the sound system. All 18 at once, on an M1: no gaps, no sample different.
- `noctave playtest song.song 30 rate` changes the sample rate of the output while playing. `switch` and `unplug` change to a stand-in device and take it away.
- Loudness was compared with ffmpeg's `ebur128` and agrees to a tenth.

Not tested: a real microphone and a real MIDI keyboard (stand-ins were used), moving to real headphones or a second real speaker while playing, MusicXML in a notation app, macOS before 27 (it is built for 14 and newer), and Intel Macs. Nobody listened: the sound was judged by measuring.

## Windows

The Windows version is a program of its own around the same engine. Nothing in `Engine/` or `Starters/` is copied or changed; the build takes them from there. It is being made: `noctave.exe` is there, the app is not yet.

| Folder | What it is |
| --- | --- |
| `Windows/Songsheet.Core/` | What `Core/` is on the Mac, in C#: files, saving, measuring, SoundFonts, the player, the MCP server. The engine runs in V8 through ClearScript. No Windows code, so it is built and tested on a Mac too. |
| `Windows/Songsheet.Windows/` | What only Windows has: playing through WASAPI, reading mp3 and m4a and saving m4a through Media Foundation. |
| `Windows/noctave/` | `noctave.exe`, with the same commands as on the Mac. |

The player works as on the Mac. The sound system's own thread only copies finished bars; it waits for nothing and makes no garbage. When another output is chosen, Windows moves the sound there; only when that fails does the player open the output again, at the place where it stopped.

- `Windows/test.ps1`: the engine's own tests in Node, the MCP server, and the C# tests. `-Sound` also compares 690 saved tracks with the engine in Node: none may differ by more than one step of sixteen bits.
- `noctave playtest song.song`: plays a song at volume 0 through the real sound system and compares each sample. All 31 songs, eight at a time: no gaps, no sample different.
- What was tried on a real PC, and what was not, is in [WINDOWS-PROOF.md](WINDOWS-PROOF.md).

Not tested: Windows on ARM. `noctave.exe` is built for it, and nobody has run it.

## Making a release

`Scripts/release.sh` builds for Apple Silicon and Intel, signs with a Developer ID certificate, has Apple check the app and the disk image, and writes `build/Songsheet-<version>.dmg` with its SHA-256. Both kinds of processor make the same sound, sample for sample. Before that, set the version in `project.yml` and run `xcodegen generate`, `Scripts/test.sh sound` and `Scripts/play-all.sh`.

## Old songs stay as they are

A new word never changes the meaning of an old one. If a song has a sound, sample or riff of its own with the name of a newer word, its own wins. In `reader.js`, `mine(name)` asks that, and `FRESH` and `MADE_LATER` list what came later. Whoever adds a word adds it there too, and then runs `same.js` and `Scripts/test.sh sound`.

## Where new things would go

- **An instrument**: a function in `instruments.js`, its name in `FRESH` in `reader.js`, and a row in the guide. `Tests/js/instruments.js` measures tuning, level and clicks.
- **A scale, tuning or rhythm**: a line in `tables.js`, with its source in `docs/SOURCES.md`.
- **Consonants for the singer**: `singer` in `instruments.js` gets a vowel for each note. Consonants would be short noises and gaps between them. Someone has to listen while that is made, so it was left out.

A change to what the reader accepts gets a new version number in `docs/NOCTAVE.md`.
