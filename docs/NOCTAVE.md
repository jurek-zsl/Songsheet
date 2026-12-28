# Noctave 2.0

Noctave is a small language for music. You write a song as plain text, and Songsheet plays it. Songs are files that end in `.song`.

This guide is the whole language. What it says is what the reader does. Everything from Noctave 1.0 means the same in 2.0.

The first half, up to **Riffs**, is enough for many songs. After it come tuning, time, ways to play a note, harmony and the rest.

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
| `C4` | A note: a letter from A to G, `#` or `b` if you need it, and an octave. `C4` is middle C. See **Tuning** for the highest notes. |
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

There are many more under **Instruments**.

A line with only chords or notes and no sound is played by the piano.

## Chords

A capital letter, `#` or `b` if you need it, then one of these. Nothing after the letter is a major chord.

`m` `m6` `7` `maj7` `m7` `m7b5` `dim7` `sus2` `sus4` `7sus4` `dim` `aug` `add9` `madd9` `9` `m9` `maj9` `m11` `13`

- `C/G` puts a G below the chord.
- Chords stay in the octave around middle C, so they move smoothly. To place each note yourself, write `C3+G3+E4`.
- The six bass sounds (`bass`, `sub`, `boom`, `reese`, `growl`, `acid`) play only the lowest note of a chord, in octave 2. So the same chords can be given to both:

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
| `once` | A line that is shorter than its part plays one time and does not start again |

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
| `duck` | 0 to 100 | Makes room for every kick. `duck 60 by snare` makes room for another line. |
| `deep` | -24 to 24 | The low part, louder or softer, in decibels: under 200 hertz |
| `mid` | -24 to 24 | The same for the middle, around 1000 hertz |
| `bright` | -24 to 24 | The same for the high part, above 4000 hertz |
| `squeeze` | 0 to 100 | A compressor: loud and quiet places come closer together |
| `phaser` | 0 to 100 | Slowly turning, like wind |
| `flanger` | 0 to 100 | Slowly sweeping, like a jet |
| `wobble` | a length | Opens and closes `cut` in time: `1/8` |
| `gate` | a length | Chops the sound in time: `1/16` |
| `attack` | 0 to 5000 | How slowly a note starts, in thousandths of a second |
| `release` | 0 to 8000 | How slowly it ends |
| `transpose` | -48 to 48 | Moves every note by half steps |
| `human` | 0 to 100 | Small mistakes in time and loudness |
| `slices` | 2 to 64 | How many pieces a sound file is cut into. 16 is usual. |

A length is a part of a whole note: `1/4` is one beat, `1/8` half a beat, `3/16` three quarters of a beat.

`from>to` moves an effect slowly from the start of the part to its end. This works for all but `attack`, `release`, `transpose`, `human`, `slices`, `vibrato`, `late` and `steps`:

```
supersaw reverb 40 cut 300>9000 duck 60: Am | F | C | G
bass drive 30 cut 900 wobble 1/4>1/16: A1 | F1 | C2 | G1
```

For a change that is not one straight line, name more values, and with `@` the bar each one is reached in, counted from 0: `cut 300>6000@8>800@12>12000`. The last one without a place is reached at the end of the part.

### Making room

`duck` turns a line down at every kick. With `by` and a name it does that for another line: at each stroke of a drum, or for as long as any other sound is heard, such as a voice.

```
pad duck 70: Am | F | C | G
guitar duck 50 by snare: Am | F | C | G
strings duck 60 by lead: Am9 | Fmaj9 | Cmaj9 | G6
kick: x...x...x...x...
snare: ....x.......x...
lead: . . . . | E5 - D5 - | . . . . | D5 - B4 -
```

### Buses

A bus is a group of lines that are mixed first and then treated as one. Write a `bus` line with a name and effects, and send lines to it with `to`:

```
bus drumkit: squeeze 60 drive 15 bright 3
bus band: reverb 25 duck 50

kick to drumkit: x...x...x...x...
snare to drumkit: ....x.......x...
hat to drumkit: x.x.x.x.x.x.x.x.
strings to band: Am | F | C | G
piano to band: Am | F | C | G
```

- A bus takes all effects of the table above except those of the notes: `attack`, `release`, `transpose`, `human` and `slices`.
- A `bus` line above the parts is for the whole song. The same name under a part changes it for that part; what it does not name stays.
- A bus goes to the master, not into another bus.

## Master

`master:` changes everything together. Above the parts it is for the whole song. Under a part it is for that part, and what it does not name stays as it is above.

```
master: loud 60 space 55 repeats 40 time 3/16
piano reverb 40 delay 30: Am9 | Fmaj9
```

| Word | Numbers | Does |
| --- | --- | --- |
| `loud` | 0 to 100 | Pushes everything to the front |
| `volume`, `drive`, `crush`, `cut`, `res`, `lowcut`, `width`, `deep`, `mid`, `bright`, `squeeze`, `phaser`, `flanger` | as above | For the whole song |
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

A riff can also be moved, repeated, or longer than a bar; see **Riffs and parts that change**.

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
| `fade`, `sustain` | 5 to 20000, 0 to 100 | The note falls in this many thousandths of a second to this loudness, and stays there |
| `lowpass` `highpass` `bandpass` `notch` | | What `cut` does: keeps what is below it (usual), above it, around it, or all but that |
| `partials` | up to 32 numbers | A wave of your own: how loud each partial is, from 0 to 100: `partials 100,0,50,0,25` |
| `morph` | 10 to 60000 | With `partials 100>20,80>0,0,100` the wave goes from one list to the next in this many thousandths of a second |
| `fm-fall` | 5 to 20000 | How quickly `fm` fades, for bells and struck sounds |
| `sway` | 0.05 to 40 | A slow movement, so many times a second |
| `sway-cut`, `sway-loud`, `sway-pitch` | 0 to 100, 0 to 100, 0 to 1200 | What `sway` moves, and how much; pitch in hundredths of a half step |

```
sound tines: sine fm 45 ratio 7 fm-fall 250 fade 1800 sustain 0
sound breathing: partials 100,60,30>100,10,80,0,40 x3 detune 12 spread 70 morph 3000 cut 2500 sway 0.3 sway-cut 50 attack 400 release 1500
sound siren: saw bandpass cut 900 res 40 sustain 100 sway 5 sway-pitch 80

tines: E5 G5 B5 G5 | D5 G5 A5 G5
breathing: Em9 | Gmaj9
siren volume 30: B4 - - - | A4 - - -
```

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
- A file is not stretched to fit the tempo by itself. Words in brackets do that, and choose a part of it. The pitch stays:

| Write | Means |
| --- | --- |
| `x(from 12.5)`, `x(from 12.5 to 20)` | A part of the recording, in seconds |
| `x(stretch 120)` | A fifth longer. 25 to 400; 50 is twice as fast. |
| `x(whole)` | Plays to its end, however short the step is. For a long recording such as a sung verse. |
| `x(fit)` | As long as the step and its dashes, so `x(fit) - - -` fills a bar |
| `x^-3` | Three half steps lower. It gets longer too, unless there is a `stretch 100` or `fit`. |

```
sample take: take1.wav
tempo 90
take: x(whole, from 0.4) | . | . | .
piano: Am | F | C | G
```

### Recording in Songsheet

The microphone button records you while the song plays. macOS asks once whether Songsheet may use the microphone. The take is kept beside the song in a folder called Recordings, and a `sample` line and a line with `once` and `x(whole, from …)` are written for you, so that it starts together with the part. Use headphones, or the song is recorded too.

## Words and the singer

A `lyrics:` line goes under the line that it is sung to:

```
tempo 84
key G major
singer: 5@3 1 2 3 | 5 - 3 - | 2 3 [2 1] 7@3 | 1 - - -
lyrics: Morn-ing on the | wa-ter, | slow and sil-ver _ | light
piano: G | D | C D | G
```

- Each word goes to one note. `-` inside a word cuts it into syllables. A `-` or `_` by itself lets the word before go on for one more note.
- With `|` the words keep to their bars; without it they run on.
- Words are shown and lit while the song plays, and go into MIDI and MusicXML files.

`singer` sings the vowels of these words: *ah*, *eh*, *ee*, *oh*, *oo* and a hum for *mm*. It does not say consonants, so nobody will understand a text. English spelling is not a good guide to vowels; write `ah` or `oo` where it guesses wrong. For a real song, record a voice.

## Tuning

### Notes between the notes

| Write | Means |
| --- | --- |
| `Ed4` | E half flat, a quarter tone below E. `d` is a flat turned round. |
| `Ft4` | F half sharp, a quarter tone above F. `t` is half of a sharp. |
| `Edb4`, `Ft#4` | Three quarters of a tone down or up |
| `Ebb4`, `F##4` | Double flat and double sharp |
| `E4(-14)` | 14 cents lower. There are 100 cents in a half step. Also inside a chord: `C4+E4(-14)+G4(+2)`. |

Notes go from `C-1` to `G9`, the whole range of MIDI. Two octaves need care: `C7` and `C9` are chords, so write those notes with a small letter, `c7` and `c9`.

### Keys and scales

`key` gives the first note and a scale. After that, numbers are the notes of the scale:

```
key D bayati
strings: 1 2 3 4 | 5 4 [3 2] 1 | 8 7 6 5 | 4 3 2 1
piano:   1@3 - 5@3 - | 1@3 - - -
```

- `1` is the first note, in the octave around middle C. In a scale of seven notes `8` is the first note an octave higher, `0` is the note below `1`, and `-1` the one below that.
- `5@3` is note 5 in octave 3. `4#` and `7b` are a half step off.
- `key D` is D major and `key Dm` is D minor. `key D3 rast` makes `1` the D of octave 3. `key 295hz pelog` puts the first note at 295 hertz.
- Written notes such as `E4` stay what they are; a key does not change them.
- A key above the parts is for the whole song, under a part for that part, and between a sound and its colon for that line: `flute key D dorian: 1 2 3`.

| From | Scales |
| --- | --- |
| Western | `major` (`ionian`) `minor` (`aeolian`) `harmonic` `melodic` `dorian` `phrygian` `lydian` `mixolydian` `locrian` `pentatonic` `minorpentatonic` `blues` `wholetone` `diminished` `altered` `chromatic` |
| Japanese, in equal steps | `hirajoshi` `insen` |
| Arabic maqam, in quarter tones | `rast` `bayati` `hijaz` `saba` `sikah` `huzam` `ajam` `nahawand` `kurd` `nikriz` `suznak` `husayni` `jiharkah` `hijazkar` `nawaathar` |
| Turkish makam, in commas | `turkishrast` `ussak` (`uşşak`) `huseyni` `turkishhicaz` (`hicaz`) `kurdi` `buselik` `cargah` `segah` `karcigar`, and `nihavend` in equal steps |
| Persian dastgah | `shur` (`nava`) `homayun` `mahur` `persiansegah` `chahargah` |
| North Indian that | `bilaval` `yaman` (`kalyan` `kalyani`) `khamaj` `bhairav` `kafi` `asavari` `bhairavi` `purvi` (`poorvi`) `marva` `todi`, and `bhupali` (`bhoopali`) `malkauns` |
| Javanese gamelan | `slendro` `pelog` |

These are starting points. In real practice players bend the notes, and tunings differ from place to place, teacher to teacher and instrument to instrument. `docs/SOURCES.md` says where each comes from and what was checked.

### Other tunings

`tuning` changes how all the note names are tuned. The A of octave 4 stays at its pitch.

| Line | Means |
| --- | --- |
| `tuning equal` | Twelve equal steps, as without the line |
| `tuning just C` | Pure chords in C, and rough ones far from it |
| `tuning pythagorean` | Pure fifths |
| `tuning meantone` | Pure major thirds, for old music |
| `tuning werckmeister` | A keyboard tuning of around 1700 |
| `tuning 19` | The octave in 19 equal steps, or any number from 2 to 311. Names work if the tuning has a good fifth, as 17, 19, 22, 24, 31 and 53 do. Without a key, numbers are its steps. |
| `tuning 0 150 5/4 3/2` | Your own notes, in cents or ratios, from low to high. With twelve of them the names are tuned; otherwise use numbers. |
| `pitch 432` | How many hertz the A of octave 4 has, 380 to 500. 440 if you do not write it. |

`scale` gives a scale of your own a name. It can come from a Scala file, which is looked up beside the song:

```
scale mine: 0 204 5/4 498 3/2 906
pitch 442
key G mine
pluck tuning just G: G4 B4 D5 | 1 3 5
```

A `scale` line counts for the whole song, wherever it stands. `scale old: ~/Scales/old.scl` reads the file. The last number of a list is the octave if it is `2/1` or `1200`.

## Time

### Bars

| Line | Means |
| --- | --- |
| `beats 7/8` | Seven eighths in a bar. `tempo` still counts quarter notes. |
| `beats 2+2+3/8` | The same, and how they are grouped |
| `beats: 4 | 3/4 | 7/8` | A length for each bar. It goes round like every line. |
| `pickup 1` | The first bar is only one beat long. `pickup 3/8` works too. |
| `seconds 20` | Every bar lasts 20 seconds, 0.5 to 120, whatever the tempo. For music without a pulse. |

The steps of a bar still share it evenly. Two ways to share it otherwise:

| Step | Means |
| --- | --- |
| `C4:3 D4` | C4 is three times as long as a step without a number. Numbers such as `1.5` work, on rests and brackets too. |
| `[C4 D4 E4]:2 F4` | Three notes in the time of two: a triplet over two beats |

```
tempo 132
beats: 7/8 | 7/8 | 5/8
drums: kick:2 snare:2 kick:3 | kick:2 snare:2 kick:3 | kick:3 snare:2
bass: [A1 A1 C2]:3 E2:4 | A1:7 | G1:3 F1:2
```

### Tempo

| Line | Means |
| --- | --- |
| `tempo 90>120` | Faster and faster, from the start of the part to its end. Above the parts: over the whole song. |
| `tempo 90>60@4>80@8` | 60 is reached at the end of bar 4, 80 at the end of bar 8 |
| `tempo: 90 | 90>70 | 60 80 100 | 90` | A tempo for each bar. Several numbers share the bar like steps, `-` keeps the tempo, and the last one stays. |
| `swing 50 1/16` | Swings sixteenths instead of eighths |
| `groove 0 12 -4 15` | How many thousandths of a second each sixteenth is late, from -100 to 100. The list goes round. |

`C4(pause)` stops time for everyone at the end of that step, for one beat; `C4(pause 2.5)` for two and a half. What sounds goes on.

```
tempo: 76 80 72 60 | 70 84 80 58
piano: C5 E5 G5 B5(pause 0.5) | A5 G5 E5 D5(pause 2)
piano: C3+G3 - - - | F3+C4 - G3+B3 -
```

### Lines against each other

`steps`, a length, and the line runs on its own: every step is that long, and the line goes round without looking at the bars. `|` is only there to be read.

```
tempo 108
beats 4
cowbell steps 1/8: x . x x . x . x x . x .
conga steps 1/8:   x . . x . .
rim steps 1/4:     x . .
hat:               x x x x
```

A part that only has such lines is as long as the longest of them.

## Instruments

| Group | Sounds |
| --- | --- |
| Strings | `violin` `viola` `cello` `contrabass`, groups of them: `violins` `cellos`, plucked: `pizzicato` `harp` |
| Winds | `piccolo` `recorder` `clarinet` `oboe` `bassoon` `sax` `trumpet` `trombone` `horn` `horns` `tuba` |
| Voice | `singer`; see **Words and the singer** |
| Keys | `harpsichord` `celesta` `accordion` `harmonica` |
| Guitars | `acoustic` with steel strings, `nylon`, `twelve` with twelve strings, `metal` distorted, `banjo` `mandolin` |
| Bass | `upright` plucked double bass, `slap` |
| Bars and bells | `marimba` `vibraphone` `xylophone` `glockenspiel` `tubular` `timpani` `kalimba` `steelpan` |
| Middle East | `oud` `ney` `duduk` |
| India | `sitar` |
| East Asia | `koto` `shamisen` `shakuhachi` `erhu` |
| Africa | `kora` `balafon` |
| Gamelan | `saron` `bonang` `gender` `gong` |
| Europe | `bagpipe` |

They are worked out by the synth from how such instruments sound. They are sketches, not recordings: a close-up solo violin will not fool anyone. For the real thing, use **SoundFont and SFZ** files.

- Played harder, they get brighter as well as louder. Use `(pp)`, `(ff)` and `dynamics` rather than `volume` for that.
- `metal` goes through an amplifier, so chords growl together. Power chords such as `E5@2` are clearer than full ones. `metal palm: E2*4` gives short, dark strokes.
- Good places to play: `violin` G3 to E7, `cello` C2 to A5, `horn` B1 to F5, `trumpet` F#3 to D6, `clarinet` D3 to Bb6, guitars E2 to E6, `upright` E1 to G4. Other notes work, but sound less like it.

### Drums played with the hands

These have a line of their own and strokes by name. `x` is the usual stroke, `X` loud, `o` soft.

| Drum | Strokes |
| --- | --- |
| `tabla` | `dha` `dhin` `na` `tin` `ta` `tun` `ti` `ri` `ki` `ka` `ke` `kat` `ge` |
| `darbuka` | `dum` `tek` `ka` `sak` |
| `riqq`, `daf` | `dum` `tek` `ka` |
| `djembe` | `bass` `tone` `slap` |
| `dundun`, `taiko` | `don` `ko` `ka` |
| `cajon` | `bass` `slap` `tip` |
| `bongos` | `hi` `lo` `slap` |

`dum`, `tek` and `ka` work on all of them.

More drums for a `drums:` line, or a line of their own: `clave` `woodblock` `agogo` `triangle` `timbale` `bongo` `surdo` `maracas` `cabasa` `guiro` `cuica` `splash` `china`.

### Rhythms by name

One of these words alone on the line of a hand drum plays that cycle, round and round, however long the bars are:

| From | Rhythms |
| --- | --- |
| North Indian tala | `teental` 16 beats, `jhaptal` 10, `ektal` 12, `rupak` 7, `keherwa` 4, `dadra` 3 |
| Arabic iqa' | `maqsum` `baladi` `saidi` 4 beats, `malfuf` `ayyub` 2, `samai` 10 half beats |
| Turkish usul | `sofyan` `duyek` 4 beats, `aksak` 9 half beats |

```
tempo 96
key D3 bayati
darbuka: maqsum
riqq quiet: x*2 x*2 x*2 x*2
oud: 1 - [4 3] 2 | 3 2(slide 1) 1 -
```

A drummer changes a cycle all the time; write the strokes yourself for that.

## Ways to play a note

Words in brackets after a step say how it is played. Several can stand together: `C4(trill, pp)`.

| Loudness | Means |
| --- | --- |
| `C4(pp)` | `ppp` `pp` `p` `mp` `mf` `f` `ff` `fff`, from very soft to very loud. `mf` is as without a word. `sfz` is a sudden loud note. |
| `C4(p>ff)` | One note that grows or fades |
| `C4(swell)` | Grows and fades |
| `C4(accent)` | Louder |

| Notes | Means |
| --- | --- |
| `(legato)` | Flows into the next note |
| `(staccato)` | Half as long |
| `(tenuto)` | Its whole length, on a line that is `staccato` or `legato` |
| `(slide D4)` | Comes from D4. `C4>G4` goes to another note. |
| `(scoop)`, `(fall)` | Starts a little low; drops at the end |
| `(bend 2)`, `(bend 2 back)` | Bends up by two half steps, and back. `-1` bends down, `0.5` by a quarter tone. |
| `(vibrato 40)` | Trembles, 0 to 100. 35 without a number. |
| `(shake)` | A wide, slow trembling, as in Indian singing |
| `(trill)`, `(trill 1)` | Goes to the next note of the key and back, fast; or by so many half steps |
| `(mordent)`, `(turn)` | One quick step down and back; above, itself, below, itself |
| `(grace D4 E4)` | Up to six quick notes before this one |
| `(tremolo)`, `(tremolo 1/16)` | Again and again |
| `(harmonic)` | A thin sound an octave up |
| `(palm)` | A hand rests on the strings |
| `(strum)`, `(strum up)` | The notes of a chord one after another, like a hand over strings |
| `(roll)`, `(roll down)` | The same, slower |

These words can also stand between a sound and its colon, for the whole line: `legato` `staccato` `tremolo` `strum` `palm`, and `vibrato 30`.

```
tempo 80
key E minor
strings legato vibrato 25: E4(p>f) - G4 A4 | B4(trill) - A4(turn) - | E4(slide B3, pp) - - -
guitar strum: Em(f) Em(strum up, p) G D
```

| Effect | Numbers | Does |
| --- | --- | --- |
| `dynamics` | 0 to 200 | How hard the notes are played. 100 is usual. |
| `vibrato` | 0 to 100 | How much every note trembles |
| `late` | -200 to 200 | Plays later, or earlier below 0, in thousandths of a second |
| `steps` | a length | The line runs on its own; see **Lines against each other** |

### Over many bars

Every effect that can move takes more than two numbers. Without places they are spread evenly over the part. `@8` means at the end of bar 8.

```
tempo 90
strings dynamics 20>140@6>40@8 cut 600>6000@6>900: Am@3 | F@3 | C@3 | G@3 | Am@3 | F@3 | E@3 | E@3
```

## Harmony

A chord is a capital letter and what follows it. Besides the names under **Chords**, these can be put together: `m` `maj` `dim` `aug` `sus2` `sus4` and `6` `7` `9` `11` `13`, then any of `b5` `#5` `b9` `#9` `#11` `b13`, and `add9`, `add11`, `no3`, `no5`. So `C7b9`, `C7#11`, `Cmaj7#5`, `Cm9b5`, `C13b9`, `Cmaj9#11`. Also `C6/9`, `C7alt`, `Cmmaj7`, `Cø7` (or `Chdim7`) and the power chord `Cpow`.

| Write | Means |
| --- | --- |
| `Am7` | Folded into the octave around middle C, so chords move smoothly |
| `Am7@3` | Built up from the A of octave 3. `E5@2` is a power chord, because of the octave. |
| `Am7@3(inversion 1)` | Starts on its second note |
| `Am7@3(drop 2)` | The second note from the top an octave lower. `drop 3` too. |
| `Am7@3(open)` | Spread over two octaves |
| `V7`, `ii7`, `bVII`, `viio7`, `V7/ii` | Roman numbers in the key. Capitals are major, small letters minor. `V7/ii` leads to `ii`. They take `@3` and all endings. |

`&` puts several voices into one bar. Each voice has its own steps and holds its own notes:

```
tempo 100
swing 60
key Bb major
piano: Bb4 C5 D5 F5 & D4 - Bb3 - | G5 - F5 - & Eb4 D4 C4 -
epiano: ii9@3 V7b9@3 | Imaj9@3 V7/ii@3
bass: C2 F2 | Bb1 G1
```

## Riffs and parts that change

```
seed 3
key A minor
play: verse x2, verse 2

hook = 1 3 5 8 | 7 5 [3 2] 1

[verse]
lead: hook | hook(up 2)
bass: A1 - E2 - | A1 - G1 - | C2 - G2 - | E2 - - -
drums: kick {hat, hat hat, open} snare hat

[verse] ending 1
lead: 8 - - -

[verse] ending 2
lead: 5 - 1 -

[verse 2] like verse up 3 without drums
bass: A1 | A1 | C2 | E2
```

| Write | Means |
| --- | --- |
| `hook = C4 | D4` | A riff can be longer than a bar. Then its name stands alone in a bar and takes as many as it needs. |
| `hook^5` | The riff 5 half steps higher |
| `hook(up 2)`, `hook(down 1)` | Moved in the scale of the key |
| `hook*2` | Twice |
| `{C4, E4 G4, .}` | One of these each time round, by chance. Up to 32, with commas between them. |
| `seed 3` | Other choices, but the same ones each time the song is saved. This is also for `?` and `human`. |
| `[verse] ending 1` | Plays after the verse, the first time round. `ending 2` the second time, and the last ending for all rounds after it. |
| `[verse 2] like verse` | All the lines of the verse. Lines written here take the place of those with the same sound, or are added. |
| `[verse 2] like verse` and then `lyrics: …` | The same tune with other words. The `lyrics:` line stands first, right under the name of the part. |
| `like verse up 3` | Moved by half steps; `down 3` too |
| `like verse without drums` | Leaves lines out. Several go with commas. |

## SoundFont and SFZ

If you have instruments as `.sf2` or `.sfz` files, a `sample` line opens them, and the name plays notes like any other sound:

```
sample grand: ~/Sounds/piano.sf2
sample brass-section: ~/Sounds/orchestra.sf2 61
sample harp2: harp/harp.sfz

grand: C4+E4+G4(p) - G4(ff) -
```

- After the file stands which sound in it you want, by number, `bank:number` or name. Without it, the first one plays.
- The notes and how hard they are played choose the recordings, and long notes go round in the loops of the file.
- Filters, vibrato and other movements written in such files are left out. In SFZ files, only the first of several takes is used. `.sf3` files cannot be read.
- Songsheet comes with no such files. Look at the licence of those you download before you share music made with them.

## Chance

`?`, `{ }` and `human` use the same luck each time a song is saved, so a saved song is always the same. When a song goes round while playing, each round is different.

## MIDI, sheet music and keyboards

**A MIDI file into a song.** File > Import MIDI File makes a new song from it: tempo, bars, parts (from the markers in the file), a line for each instrument and drum, and words. Notes go to the simplest rhythm that is near enough, chords become `C4+E4+G4`, and voices that overlap get `&`. Quarter tones and other fine tuning stay, written in cents. Slides inside a note and the sounds of the other program do not come over.

**A song into a MIDI file.** Export > MIDI File keeps every note, its time, strength and tuning, swing, ornaments, slides, words and part names. Each sound becomes the nearest one of the usual list of 128. A line that is not tuned in half steps gets a channel for each note that sounds at the same time, with its own pitch bend. Recordings, chopped drum loops and effects are not in it.

**A part as a loop.** Export > Loop of This Part writes a wav file of the part that is shown, exactly as long as its bars, which goes round and round without a seam: what rings on after the last bar is heard at the start. The file has loop points, which samplers, game engines and many music programs read. Chance and choices are thrown once, so each round is the same.

**Sheet music.** Export > Sheet Music writes a MusicXML file, which notation programs open and print. It holds what is written, not how it is played: swing, `late` and chance are left out. Notes between the notes are written as parts of a half step, and drums share one staff.

**A keyboard.** Song > Show Keyboard shows a piano for the mouse, and listens to every MIDI keyboard that is connected. Choose its sound at the left.

- `Record Keys` plays the part that is shown once, and writes what you played as a new line. It moves your notes to the nearest simple rhythm, so nobody has to play exactly in time.
- `Write at Cursor` writes each key where the cursor is. Keys pressed together become one step, such as `C4+E4+G4`.

## Limits

Noctave does not have these:

- A voice that sings words that can be understood. `singer` only has vowels.
- Real recorded instruments. All sounds are made by the synth, except your own sound files, SoundFonts and SFZ instruments.
- Sheet music on the screen. Save as MusicXML and open that in a notation app.

A song can have 4000 bars and 100000 notes and hits, and a bar can have 128 steps. What goes past that is not played, and the song says so.

## When something is wrong

The reader never stops at a problem. It says what is wrong and where, leaves out that step or line, and plays the rest.

| Mistake | Instead |
| --- | --- |
| `C` for a single note | `C4`. `C` is a chord. |
| `Bb` for the note B flat | `Bb4`. `Bb` is a chord too. |
| `piano: kick` | Put drum names on a line that starts with `drums:`. |
| `piano: C4 E4 G4` in a bar of 4 beats | Three even steps. For three beats and a rest write `C4 E4 G4 .` |

## Making it sound good

These are habits, not rules.

- Keep the deep end for one thing at a time: a kick and one bass line. `duck 40` on the bass makes room for the kick.
- Give each sound its own place with `cut`, `lowcut`, `pan` and octaves before you make it louder.
- Change something every 4 or 8 bars: take a line away, open a `cut`, add a fill.
- Put `reverb` and `delay` on two or three lines, not on all. Leave the kick and the bass dry.
- `loud 40` to `loud 70` on the master is usual for dance music. Quiet music needs none.
- Reading the numbers helps if you cannot listen: near -14 LUFS is as loud as most music that is streamed, -20 is quiet, above -9 is very loud. The true peak should stay below 0.
