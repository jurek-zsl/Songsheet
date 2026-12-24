# Songsheet

A small Mac app for writing music as text. You type a song, press Cmd+Return, and it plays. What you change is heard from the next bar on.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dark.jpg">
  <img src="docs/light.jpg" alt="A song in Songsheet: the text, the parts above it, and the mixer beside it">
</picture>

The language is called **Noctave**, from *note* and *octave*. Songs are files that end in `.song`.

```
tempo 92

drums: kick hat snare hat | kick hat snare [hat hat]
bass: C2 - G2 . | A1 - E2 .
epiano reverb 30: Cmaj7 | Am7
```

[The Noctave guide](docs/NOCTAVE.md) is the whole language on one page. It is also in the app, under Help.

## What it does

- Plays while you write, lights up the notes that sound, and loops one part if you like.
- Shows mistakes where they are and says what to write instead. The rest keeps playing.
- Has a mixer, a beat grid and a list of sounds. They change the text, so the text is always the whole song.
- Comes with 18 songs to start from, 6 of them full length.
- Saves m4a, wav, or a wav file for each track.
- Lets Claude and Codex write, check, measure and play songs with you.

## Build it

You need a Mac with Xcode 26 or newer. Nothing else is downloaded.

```bash
Scripts/build.sh
```

This makes `build/Songsheet.app`. Move it to Applications. It is signed for your own Mac only; to give it to other people it would need a developer certificate.

## Claude and Codex

Choose **Songsheet > Connect Claude and Codex**. The window shows the exact command for each and runs it only when you click Connect. Then ask, for example: "Write a slow, warm song with Songsheet, and play it for me."

They can only reach songs in your songs folder (`Music/Songsheet` unless you choose another) and songs that are open in the app. An AI cannot hear, so it gets numbers: loudness, peaks, and the level and balance of each part and track.

When we tried it, Claude wrote new songs by itself. Codex used all the tools and changed songs well, but would not compose a new one.

## The noctave tool

The same engine, for the Terminal. It is inside the app at `Songsheet.app/Contents/MacOS/noctave`.

```
noctave check song.song             problems, length and parts
noctave measure song.song           loudness, peaks and balance
noctave save song.song out.wav      also out.m4a, or a folder for separate tracks
noctave play song.song
noctave mcp                         the server for Claude, Codex and others
```

## Tests

```bash
Scripts/test.sh
```

This needs Node as well. [Design notes](docs/DESIGN.md) say how it is built, how it was measured and where new things would go.

## Limits

Twelve equal notes in an octave, one tempo for each part, no sung words, no recording, no MIDI and no sheet music. All instruments are made by a synth. The guide has the full list.

## Licence

No licence has been chosen yet, so all rights are reserved for now.
