<div align="center">

<img src="docs/images/icon.png" width="128" alt="The Songsheet icon">

# Songsheet

**Write music as text. Press play.**

A small, native Mac app for composing in plain words, with a mixer, a beat grid,<br>more than 80 instruments, and Claude and Codex as co-writers.

[![Release](https://img.shields.io/github/v/release/jurek-zsl/Songsheet?label=release&color=e8663c)](https://github.com/jurek-zsl/Songsheet/releases/latest)
[![macOS 14 or newer](https://img.shields.io/badge/macOS-14%20or%20newer-3478f6)](#install)
[![Apple Silicon and Intel](https://img.shields.io/badge/Apple%20Silicon-and%20Intel-555)](#install)
[![MIT licence](https://img.shields.io/github/license/jurek-zsl/Songsheet?color=2ea44f)](LICENSE)

[**Download for Mac**](https://github.com/jurek-zsl/Songsheet/releases/latest) · [The language](docs/NOCTAVE.md) · [Kinds of music](docs/STYLES.md) · [How it is built](docs/DESIGN.md)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dark.webp">
  <img src="docs/images/light.webp" width="900" alt="A house track playing in Songsheet: the song as text, its parts above, the mixer beside it, and the notes that sound lit up">
</picture>

</div>

## A song is a page of text

```
# Harbour Lights

tempo 92
play: verse x2

[verse]
kick: x . x .
snare: . x . x
bass: C2 - G2 . | A1 - E2 .
epiano reverb 30: Cmaj7 | Am7
flute delay 25: E5 [G5 A5] G5 - | E5 [D5 C5] D5 -
```

One line is one instrument. Steps share the bar, `|` starts the next one, `-` holds a note and `.` is a rest. Paste it into a new song and press <kbd>Cmd</kbd> <kbd>Return</kbd>.

The language is called **Noctave**, from *note* and *octave*. [The guide](docs/NOCTAVE.md) explains all of it on one page, and is in the app under Help.

## What it does

<table>
<tr><td width="190"><b>Plays while you write</b></td><td>A change is heard from the next bar on. Notes light up as they sound, and any part can loop.</td></tr>
<tr><td width="190"><b>Helps with mistakes</b></td><td>Each problem is marked where it is, with what to write instead. The rest keeps playing.</td></tr>
<tr><td width="190"><b>More than 80 instruments</b></td><td>Pianos, strings, brass, synths, drums from six kits, and instruments from many places. All made by the app, with nothing to download.</td></tr>
<tr><td width="190"><b>Your own sounds</b></td><td>Record a voice, load sound files, SoundFonts and SFZ instruments, or describe a synth in words.</td></tr>
<tr><td width="190"><b>Mixing</b></td><td>Buses, reverb, delay, filters that move, ducking, and a master with loudness.</td></tr>
<tr><td width="190"><b>Any metre, any tuning</b></td><td>Changing metres, tempo that breathes, quarter tones, scales of your own, lines that run against each other.</td></tr>
<tr><td width="190"><b>In and out</b></td><td>Reads MIDI. Saves m4a, wav, seamless loops of one part, one file for each track, MIDI, and MusicXML for notation apps.</td></tr>
<tr><td width="190"><b>31 songs inside</b></td><td>Small ones to start from, whole ones, and one for each of thirteen kinds of music.</td></tr>
</table>

### Draw a beat

The grid and the text are the same thing. Click a step and the line changes; type in the line and the grid follows.

```
kick trap: x.....x...x..... | x..x......x..x..
clap trap: ........x....... | ........x......x
hat trap: x.x.x*3.x.x.x.x*6< | x.x*4.x.x.x.x*3x*3x*8\
open trap: ..............x. | ................
```

<p align="center"><img src="docs/images/beat.webp" width="340" alt="The same beat as a grid: kick, clap, hat and open hat"></p>

The mixer works the same way: every slider is a word in the song. So the text is always the whole song, easy to read, compare and keep.

### Words and keys

Lyrics follow the tune, word by word. Play notes on the screen or a MIDI keyboard, and Songsheet writes them down.

<p align="center"><img src="docs/images/keyboard.webp" width="760" alt="A sung line with its lyrics, and the keyboard below it"></p>

## Install

1. Get `Songsheet-2.0.dmg` from the [latest release](https://github.com/jurek-zsl/Songsheet/releases/latest). It is about 2.5 MB.
2. Open it and drag Songsheet to Applications.

It needs macOS 14 or newer and runs on Apple Silicon and Intel. The app is signed and has been checked by Apple. It has no account, no tracking and no ads.

## Write with Claude or Codex

Songsheet has its own MCP server with 14 tools. Choose **Songsheet > Connect Claude and Codex**: the window shows the exact command for each, and runs it only when you click Connect. Then ask:

> Write a slow, warm song with Songsheet, and play it for me.

An AI cannot hear, so it gets numbers instead: loudness, peaks, and the balance of every part and track. It can only reach your songs folder and the songs that are open in the app.

## In the Terminal

The same engine is inside the app, at `Songsheet.app/Contents/MacOS/noctave`.

```
noctave check song.song             problems, length and parts
noctave measure song.song           loudness, peaks and balance
noctave save song.song out.wav      also .m4a, .mid, .musicxml, or a folder for separate tracks
noctave loop song.song out.wav b    part b as a loop without a seam, with loop points
noctave import tune.mid out.song    a MIDI file as a song
```

## Good to know

- **The instruments are synths.** Electronic music sounds as it should. A violin or a grand piano is a sketch, unless you load a SoundFont or SFZ instrument of your own.
- **The singer only sings vowels.** For words people can understand, record a voice.
- **The songs were checked by measuring**, not by ear: when notes start, how high they are, how loud they are.

[Kinds of music](docs/STYLES.md) says what works well, what works roughly and what is not possible.

## Build it yourself

You need Xcode 26 or newer. Nothing else is downloaded.

```bash
Scripts/build.sh          # makes build/Songsheet.app, signed for your own Mac
Scripts/test.sh           # everything except the full sound comparison
Scripts/test.sh sound     # also saves every track of every song and compares it
```

[How it is built](docs/DESIGN.md) shows where things are and where new ones would go. Found a bug or a word that should exist? [Open an issue](https://github.com/jurek-zsl/Songsheet/issues).

## Licence

[MIT](LICENSE), for the app, the engine and the songs that come with it. Songs you write are yours.
