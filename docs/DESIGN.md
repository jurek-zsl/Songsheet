# How Songsheet is built

## The pieces

| Folder | What it is |
| --- | --- |
| `Engine/` | Noctave itself, in JavaScript: `reader.js` turns text into bars and notes, `sound.js` makes the sound, `session.js` plays bar by bar, `pages.js` changes the text for the mixer and the beat grid. |
| `Core/` | Swift around the engine: playing, saving, measuring, the MCP server. Used by the app and by the tool. |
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
- `Scripts/test.sh sound`: saves every track of all 18 songs and compares 417 files with `Tests/fingerprints.txt`, which came from the plugin's engine. If you change the sound on purpose, make that file again with `Scripts/fingerprints.sh`.
- `Scripts/play-all.sh`: plays every song from start to end at volume 0 and compares each sample that comes out of the sound system. All 18 at once, on an M1: no gaps, no sample different.
- `noctave playtest song.song 30 rate` changes the sample rate of the output while playing. `switch` and `unplug` change to a stand-in device and take it away.
- Loudness was compared with ffmpeg's `ebur128` and agrees to a tenth.

Not tested: moving to real headphones or a second real speaker while playing, macOS before 27 (it is built for 14 and newer), and Intel Macs. Nobody listened: the sound was judged by measuring.

## Where new things would go

- **MIDI export**: `score.barEvents` in `reader.js` gives every note of a bar with its time in seconds, length, pitch and strength, already with swing and repeats. A writer in `Core/Export.swift` as a new `Exporter.Kind` needs nothing else.
- **Other tunings**: pitches become frequencies in one function, `hertz` in `sound.js`, and note names become numbers in one place in `reader.js`. Numbers may have fractions, so quarter tones need a way to write them, and `hertz` a tuning.
- **Tempo that changes slowly**: the length of a bar comes from `barSeconds` in `reader.js`, and `>` already means "from here to there" for knobs. `tempo 90>120` would make that length depend on the bar, and the times inside a bar bend in `barEvents`, the way swing does now.

A change to what the reader accepts gets a new version number in `docs/NOCTAVE.md`.
