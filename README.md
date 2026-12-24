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
- Knows more than pop: quarter tones and other tunings, any metre, a tempo that breathes, slides and trills, orchestral and world instruments, lines that run against each other. [What works, and how well](docs/STYLES.md).
- Records a voice or an instrument over the song, and plays your own sound files, SoundFonts and SFZ instruments.
- Reads MIDI files, and writes down what you play on a MIDI keyboard or on the screen.
- Comes with 31 songs: small ones to start from, whole ones, and thirteen kinds of music.
- Saves m4a, wav, a wav file for each track, MIDI, or MusicXML for notation apps.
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

When we tried it, Claude wrote new songs by itself; that was with Noctave 1.0. Codex uses all the tools, also with 2.0, but reworks a song that comes with the app rather than making up its own melody.

## The noctave tool

The same engine, for the Terminal. It is inside the app at `Songsheet.app/Contents/MacOS/noctave`.

```
noctave check song.song             problems, length and parts
noctave measure song.song           loudness, peaks and balance
noctave save song.song out.wav      also .m4a, .mid, .musicxml, or a folder for separate tracks
noctave import tune.mid out.song    a MIDI file as a song
noctave play song.song
noctave mcp                         the server for Claude, Codex and others
```

## Tests

```bash
Scripts/test.sh
```

This needs Node as well. [Design notes](docs/DESIGN.md) say how it is built, how it was measured and where new things would go.

## Limits

All instruments are made by a synth. They are sketches: an electronic track sounds as it should, a violin does not sound like a real one unless you load a SoundFont or SFZ instrument of your own. The singer only knows vowels. There is no sheet music on the screen. Nobody has listened to the songs yet; they were judged by measuring. [More](docs/STYLES.md).

## Licence

[MIT](LICENSE). That covers the app, the engine and the songs that come with it. Songs you write are yours.
