# What kinds of music work

Songsheet should be able to make all kinds of music. That is the goal, not a promise. This page says how far it is, style by style.

There is a piece for each of the first thirteen rows: **File > New from Starter > Many kinds of music**.

**Nobody has listened to these pieces yet.** They were judged by measuring: when notes start, how high they are, how loud each line is. That shows that the program does what the text says. It does not show that the music is beautiful, or that a player of that tradition would accept it.

| Style | How well | Why |
| --- | --- | --- |
| Electronic, techno, house, drum and bass | Works well | Its sounds are made by synths in real life too. Own sounds, buses, room for the kick, filters that move. |
| Ambient without a beat | Works well | `seconds` gives bars any length, sounds change slowly, scales can be your own. |
| Solo piano | Works roughly | A tempo for every beat, pauses and touch are all there. The piano itself is a synth, and there are no pedal marks. |
| String quartet | Works roughly | Four real voices, vibrato, slides, loud and soft. A solo violin made by a synth does not sound like a real one. |
| Orchestra | Works roughly | Long crescendos, and louder is also brighter. Sections sound better than soloists, but they are sketches. |
| Jazz | Works roughly | Swing, altered chords, voicings and walking bass are right. Nobody improvises or listens to the others; you write every note, or let chance choose. |
| Metal | Works roughly | Every metre works, also a new one in each bar. The distorted guitar is made from sums, not from an amplifier. |
| Arabic maqam | Works roughly | Quarter tones, slides and rhythms by name. Real tuning differs from place to place and moves while playing; that has to be written in cents. |
| Indian raga | Works roughly | Tunings, slides, shakes, a drone and talas. A raga is also a way of moving, which the program does not know, and the finest bends are missing. |
| Gamelan | Works roughly | Its own octaves, gong cycles, interlocking lines. Every real gamelan is tuned differently; `scale` can copy one. |
| West African polyrhythm | Works roughly | Cycles of any length against each other are exact. The drums have a few strokes each, real ones many. |
| Latin dance | Works roughly | The clave, montuno and brass are in place. The brass is a sketch, and small shifts in time have to be written with `late` and `groove`. |
| A song with a voice | Recorded: works. Sung by the program: vowels only | You can record a voice or load a file, and it stays in time. `singer` has no consonants, so nobody understands the words. |
| Rock, pop, folk, blues | Works roughly | Everything needed is there; acoustic instruments are sketches. |
| Rap, spoken word | Only with a recording | The program cannot speak. |
| Old music in old tunings | Works roughly | Meantone, Werckmeister and pure tunings are exact. The harpsichord and recorder are sketches. |

With your own SoundFont or SFZ instruments, the rows held back by the sound of the instruments get better. Songsheet comes with none.

## Not possible

- A voice that sings words you can understand.
- A sound that passes for a real recording of a violin, a guitar or a singer, without recordings of your own.
- Playing together with you: it does not listen and answer.
- Sheet music on the screen. MusicXML files can be opened in a notation app.
- More than two speakers.

## What was measured

`node Tests/js/pieces.js all` renders lines from the pieces and compares them with numbers worked out by hand.

| Piece | Compared | Largest difference |
| --- | --- | --- |
| Solo piano | 16 notes under a tempo that changes on every beat | 4.3 ms |
| String quartet | 6 cello notes | under 1 cent |
| Orchestra | loudness of every four bars | rises 19 dB over 24 bars, in every step |
| Jazz | 6 strokes of the ride, swung | 0.8 ms |
| Metal | 10 snare strokes over 7/8, 7/8, 7/8, 9/8 | 0.8 ms |
| Maqam | oud in bayati, ney in rast | 2 cents |
| Raga | flute in yaman; 16 beats of the tabla | under 1 cent; 0.5 ms |
| Gamelan | saron in pelog, 8 notes | 4 cents |
| West African | bell, claps in two, drums in three | 0.7 ms |
| Latin | the clave | 0.4 ms |
| Song | 4 notes of the singer, the middle of the vibrato | 1 cent |
| Ambient | the piece's own scale, played by strings | 9 cents |
| Electronic | the kick; chords under it | 0.5 ms; 5 dB lower |

The piano's 4 ms is mostly the measuring: soft notes start gently. The strings' 9 cents come from several players who are never quite in tune, on purpose.
