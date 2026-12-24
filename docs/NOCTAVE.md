# Noctave 1.0

Noctave is a small language for music. You write a song as plain text, and Songsheet plays it. Songs are files that end in `.song`.

This guide is the whole language. What it says is what the reader does.

## A first song

```
tempo 92

drums: kick hat snare hat | kick hat snare [hat hat]
piano: Am | F | C | G
bass:  A2 - . A2 | F2 - . F2 | C2 - . C2 | G2 - . B2
```

- A line of music is a sound, a colon, and steps.
- All lines sound together.
- `|` goes between two bars.
- The steps in a bar share it evenly. Four steps are four beats, eight steps are half beats, three steps are a slow triplet, one step fills the bar.
- A line that is shorter than the others starts again from its beginning, so one bar of drums is enough.

## Steps

| Step | Means |
| --- | --- |
| `C4` | A note: a letter from A to G, `#` or `b` if you need it, and an octave from 0 to 6. `C4` is middle C. |
| `Am` | A chord. A letter without an octave is always a chord: `C` is C major. |
| `.` | Silence. `_` is the same. |
| `-` | Holds the note before it for one more step, also across a bar line. |
| `[C4 E4]` | Several steps in the place of one. Brackets can stand in brackets, five deep. |
| `[C4 E4]*2` | The same, played twice in that place. Up to 16 times. |
| `C4+E4+G4` | Notes together, without spaces. Works for drums too: `kick+crash`. |
| `C4*4` | Repeats the note 4 times inside its step. Up to 32 times. |
| `kick(3,8)` | Spreads 3 hits over 8 steps as evenly as they go. `kick(3,8,2)` starts 2 steps later in the pattern. Up to 64 steps. |
| `%` | On its own in a bar: the bar before it again. |

Marks go at the end of a step, without spaces:

| Mark | Means |
| --- | --- |
| `C4!` | Louder |
| `C4'` | Softer |
| `C4>G4` | Slides to another note |
| `C4~` | Backwards |
| `C4?` | Plays half of the time. `C4?30` plays 30 times in 100. |
| `snare^5` | Higher by 5 half steps. `^-5` is lower. From -36 to 36. For drums and sound files too. |
| `C4*8<` | Repeats that grow louder. `>` fades, `/` climbs an octave, `\` falls an octave. |

They can be put together. A slide comes first, then the other marks, then the repeats: `snare!^2?60*8<`.

```
drums: kick snare?60 kick+hat snare*4<
lead:  C4>G4 - [E4 D4]*2 C4'
```

## Drums

There are two ways to write drums. By name, on one line:

```
drums: kick [hat hat] snare+clap [hat open]
```

Or one line for each drum, with `x` for a hit. `X` is a loud hit, `o` a soft one, `.` nothing. Signs written close together are one step each:

```
kick:  x...x...x...x...
snare: ....X.......X..o
hat:   x.x.x.x.x.x.x.x*3
```

Drums: `kick` `snare` `hat` `open` `clap` `tom` `rim` `shaker` `crash` `ride` `cowbell` `conga` `snap` `tamb`.

Effects, which last as long as their step: `riser` `faller` `impact` `zap` `vinyl` `rain`.

A kit changes how they all sound. Write its name after the drum:

```
kick 909: x x x x
hat 808:  x*2 x*2 x*2 x*4
```

| Kit | Sounds like |
| --- | --- |
| `808` | Long, round and electronic |
| `909` | House and techno |
| `break` | An old funk record |
| `trap` | Sharp and modern |
| `dusty` | Soft and worn |
| `hard` | Distorted |

`chop` is a drum loop of one bar, cut into 16 pieces. Play the pieces by number, or `x` for the loop from its start. It follows the tempo and takes a kit.

```
chop: 1 2 3 4 5 6 7 8 | [1 1] 3 11 5 [7 8] 15*4 13~ 5
```

## Sounds

| Group | Sounds |
| --- | --- |
| Bass | `bass` round, `sub` deep and clean, `boom` a long 808 that can slide, `reese` dark and moving, `growl` angry, `acid` squelchy |
| Keys | `piano`, `epiano`, `organ`, `clav`, `bell`, `mallet` |
| Synths | `lead`, `supersaw` huge and wide, `stab` a short rave chord, `hoover`, `chip` an old game console, `pad`, `glass` |
| Others | `strings`, `synthstrings`, `choir`, `brass`, `flute`, `pluck`, `guitar` |

A line with only chords or notes and no sound is played by the piano.

## Chords

A capital letter, `#` or `b` if you need it, then one of these. Nothing after the letter is a major chord.

`m` `m6` `7` `maj7` `m7` `m7b5` `dim7` `sus2` `sus4` `7sus4` `dim` `aug` `add9` `madd9` `9` `m9` `maj9` `m11` `13`

- `C/G` puts a G below the chord.
- Chords stay in the octave around middle C, so they move smoothly. To place each note yourself, write `C3+G3+E4`.
- The bass sounds (`bass`, `sub`, `boom`, `reese`, `growl`, `acid`) play only the lowest note of a chord, in octave 2. So the same chords can be given to both:

```
epiano: Dm9 | G13 | Cmaj9 | Am7/G
bass:   Dm9 | G13 | Cmaj9 | Am7/G
```

## The whole song

Each of these has a line of its own:

| Line | Means |
| --- | --- |
| `tempo 92` | Beats in a minute, 30 to 300. 100 if you do not write it. |
| `beats 3` | Beats in a bar, a whole number from 1 to 12. 4 if you do not write it. |
| `swing 40` | Moves the second half of each beat later, 0 to 100. 100 is like triplets. |
| `volume 80` | How loud the song is, 0 to 100. 80 if you do not write it. |

A note to yourself starts with `//`, or with `#` and a space at the start of a line. A line that starts with `|` goes on with the line above it.

## Parts

A name in square brackets on its own line starts a part. The play line gives the order.

```
tempo 120
play: verse, chorus x2, verse

hat: x.x.x.x.

[verse]
bass: C2 . G2 .

[chorus]
tempo 124
bass: C2 C2 G2 G2 | F2 F2 G2 G2
strings: C | F
```

- Lines above the first part play in every part.
- A part is as long as its longest line. The lines from above are only counted if the part has none of its own.
- `tempo`, `beats`, `swing` and `master` under a part are for that part only. `volume` is always for the whole song.
- `x2` plays a part twice, up to 32 times. Without a play line the parts play in the order they are written.

## Words for a sound

Words between the sound and the colon change it. They can be put together: `lead quiet echo left: C4`.

| Word | Means |
| --- | --- |
| `quiet`, `soft` | Half as loud |
| `loud` | One and a half times as loud |
| `left`, `right` | To one side |
| `high`, `low` | An octave up or down |
| `echo` | Repeats that fade away |
| `arp` | Plays a chord one note at a time. `fast` makes it twice as fast. |
| `short` | Cuts every note short |
| `mute` | This line is not heard |
| `solo` | Only lines with solo are heard |

## Effects

A word and a number, also between the sound and the colon:

| Effect | Numbers | Does |
| --- | --- | --- |
| `volume` | 0 to 200 | How loud. 100 is usual. |
| `pan` | -100 to 100 | From left to right |
| `width` | 0 to 200 | How wide. 0 is the middle only, 100 is usual. |
| `reverb` | 0 to 100 | A room around the sound |
| `delay` | 0 to 100 | Echoes from left to right |
| `drive` | 0 to 100 | Warm at 20, broken at 90 |
| `crush` | 0 to 100 | Like an old game or sampler |
| `cut` | 20 to 20000 | Takes away the bright part above this many hertz |
| `res` | 0 to 100 | Makes `cut` whistle. 10 is usual. |
| `lowcut` | 10 to 10000 | Takes away the deep part below this many hertz |
| `chorus` | 0 to 100 | Thick and watery |
| `duck` | 0 to 100 | Makes room for every kick |
| `wobble` | a length | Opens and closes `cut` in time: `1/8` |
| `gate` | a length | Chops the sound in time: `1/16` |
| `attack` | 0 to 5000 | How slowly a note starts, in thousandths of a second |
| `release` | 0 to 8000 | How slowly it ends |
| `transpose` | -48 to 48 | Moves every note by half steps |
| `human` | 0 to 100 | Small mistakes in time and loudness |
| `slices` | 2 to 64 | How many pieces a sound file is cut into. 16 is usual. |

A length is a part of a whole note: `1/4` is one beat, `1/8` half a beat, `3/16` three quarters of a beat.

`from>to` moves an effect slowly from the start of the part to its end. This works for all but `attack`, `release`, `transpose`, `human` and `slices`:

```
supersaw reverb 40 cut 300>9000 duck 60: Am | F | C | G
bass drive 30 cut 900 wobble 1/4>1/16: A1 | F1 | C2 | G1
```

## Master

`master:` changes everything together. Above the parts it is for the whole song. Under a part it is for that part, and what it does not name stays as it is above.

```
master: loud 60 space 55 repeats 40 time 3/16
piano reverb 40 delay 30: Am9 | Fmaj9
```

| Word | Numbers | Does |
| --- | --- | --- |
| `loud` | 0 to 100 | Pushes everything to the front |
| `volume`, `drive`, `crush`, `cut`, `res`, `lowcut`, `width` | as above | For the whole song |
| `tape` | 0 to 100 | Wavers like a cassette |
| `space` | 0 to 100 | How big the reverb room is. 40 if you do not write it. |
| `repeats` | 0 to 95 | How many echoes `delay` makes. 45 if you do not write it. |
| `time` | a length | How far apart the echoes are. `3/16` if you do not write it. |

All but `space`, `repeats` and `time` can move with `from>to`.

## Riffs

Give some steps a name, and use the name as a step. A riff is one bar or less, without `|`, and stands above the lines that use it. Capitals matter.

```
hook = E4 G4 [A4 G4] E4
fill = snare snare [snare snare] snare!

lead: hook | hook | [hook hook] | hook
drums: kick hat snare hat | fill
```

A name that is a note, a chord or a drum already cannot be used. A riff squeezes into the step it stands on, so `hook . . .` plays it in a quarter of the bar.

## Your own synth sounds

`sound`, a new name, and what it is made of:

```
sound buzz: saw square x5 detune 25 spread 80 cut 900 fall 3000 decay 300 drive 20
sound soft-buzz: buzz cut 500 attack 200 release 900

buzz: C3 . G3 . | C3 . Bb2 .
soft-buzz: Cm9
```

| Word | Numbers | Does |
| --- | --- | --- |
| `saw` `square` `pulse` `tri` `sine` | | The waves it is made of, one or more |
| `x5` | x1 to x9 | How many copies sound together |
| `detune` | 0 to 200 | How far apart the copies are, in hundredths of a half step |
| `spread` | 0 to 100 | How wide the copies stand |
| `sub` | 0 to 100 | Adds a deep tone an octave lower |
| `noise` | 0 to 100 | Adds hiss |
| `cut`, `res` | as above | Takes away the bright part |
| `fall`, `decay` | 0 to 20000, 5 to 10000 | `cut` starts this many hertz higher, and falls in this many thousandths of a second |
| `attack`, `release` | 0 to 5000, 0 to 8000 | How it starts and ends |
| `drive` | 0 to 100 | Warm to broken |
| `fm`, `ratio` | 0 to 100, 0.25 to 16 | Metallic, bell-like tones |
| `vibrato` | 0 to 100 | A trembling pitch |
| `octave` | -3 to 3 | Moves it by octaves |
| `bend` | -48 to 48 | Starts this many half steps off, and slides quickly to the note |

A sound can start from one of your own that stands above it, or from `sub`, `reese`, `acid`, `clav`, `supersaw`, `stab`, `hoover`, `synthstrings` or `brass`. The other sounds that come with Noctave are not made this way: naming one gives a plain saw.

A name is letters, digits, `-` and `_`, and starts with a letter.

## Sound files

`sample`, a new name, and where the file is:

```
sample loop: ~/Music/loop.wav
sample voice: voice.m4a

loop: 1 2 3 4 5 6 7 8
loop slices 8: 1 1 3 4 | x
voice: C4 . E4 .
```

- A name without a folder is looked up beside the song.
- Any sound file macOS can open will do, up to ten minutes long.
- Numbers play pieces, `x` plays from the start, and notes play the whole file higher or lower. `C4` is as it was recorded.
- A file is not stretched to fit the tempo.

## Chance

`?` and `human` use the same luck each time a song is saved, so a saved song is always the same. When a song goes round while playing, each round is different.

## Limits

Noctave 1.0 does not have these:

- Tunings other than twelve equal notes in an octave. No quarter tones.
- Written notes below C0 or above B6.
- Parts of a beat in the length of a bar. `beats 7` works, `7/8` is written as 7 beats at a faster tempo.
- A tempo that changes slowly. Each part has one tempo.
- Sung words, recording, MIDI in or out, and sheet music.
- Real recorded instruments. All sounds are made by the synth, except your own sound files.

A song can have 1000 bars and 20000 notes and hits, and a bar can have 128 steps. What goes past that is not played.

## When something is wrong

The reader never stops at a problem. It says what is wrong and where, leaves out that step or line, and plays the rest.

| Mistake | Instead |
| --- | --- |
| `C` for a single note | `C4`. `C` is a chord. |
| `Bb` for the note B flat | `Bb4`. `Bb` is a chord too. |
| `piano: kick` | Put drum names on a line that starts with `drums:`. |
| `piano: C4 E4 G4` in a bar of 4 beats | Three even steps. For three beats and a rest write `C4 E4 G4 .` |
| `hook*2` | `[hook]*2` |

## Making it sound good

These are habits, not rules.

- Keep the deep end for one thing at a time: a kick and one bass line. `duck 40` on the bass makes room for the kick.
- Give each sound its own place with `cut`, `lowcut`, `pan` and octaves before you make it louder.
- Change something every 4 or 8 bars: take a line away, open a `cut`, add a fill.
- Put `reverb` and `delay` on two or three lines, not on all. Leave the kick and the bass dry.
- `loud 40` to `loud 70` on the master is usual for dance music. Quiet music needs none.
- Reading the numbers helps if you cannot listen: near -14 LUFS is as loud as most music that is streamed, -20 is quiet, above -9 is very loud. The true peak should stay below 0.
