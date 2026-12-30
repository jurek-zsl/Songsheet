# Windows: what was proved on a real PC

Two questions had to be answered before the app is built: does the engine play without gaps, and is there a good enough text editor?

PC: AMD Ryzen 9 3900X, Windows 11 Pro 25H2 (build 26200), x64, .NET SDK 10.0.403. 28 December 2026.

## Playing: passed

The engine runs in V8 (ClearScript 7.5.1.1) and plays through WASAPI (NAudio.Wasapi 3.4.0), shared mode, following the default output. 44100 Hz float, the output ran at 48000 Hz, buffer 200 ms.

Passes with 0 gaps and no bar above 50% of its length. Each song was played from start to end.

| Song | Bars | Length | Gaps | Slowest bar | At worst, of its length | First bar |
| --- | --- | --- | --- | --- | --- | --- |
| Nerve Riot | 128 | 119.8 s | 0 | 59 ms | 7% | 129 ms |
| Iron Weather | 24 | 43.8 s | 0 | 232 ms | 11% | 178 ms |
| Glass Hornet | 96 | 121.3 s | 0 | 77 ms | 6% | 149 ms |
| Lantern Moss | 72 | 308.6 s | 0 | 221 ms | 5% | 295 ms |

Memory stayed at 80 to 85 MB. Sound began 276 to 442 ms after the start of the program.

**Aloud:** Nerve Riot was played aloud while the owner changed the sound output and changed it back. Their words: "Switched, all clean". 0 gaps, no error, and the sound system never paused for more than 33 ms. Which outputs were used, and how long the change was silent, was not written down.

**Not tried:** a slow PC, an ARM64 PC, unplugging the only output, and Bluetooth.

**Size:** published self-contained for x64, the engine, V8, NAudio and .NET take 125.0 MB in 242 files, or 52.7 MB as a zip. The app's own window toolkit is not in this number.

## The engine sounds the same

All 690 sound files made from the starters are the same as those the engine makes in Node, apart from rounding by one step in 5 of the songs. The Mac gives the same counts.

## The editor: passed

WinUIEdit 0.0.5-prerelease (Scintilla) in WinUI 3, Windows App SDK 2.7.2, on a screen at 100%. **Chosen.** The owner typed in it for two minutes on 30 December while the lights moved, and was asked about fast typing, scrolling, other letters and undo. Their words: "okay everything you asked for works". While they typed, the longest frame was 66 ms.

The test types into Nerve Riot, scrolls, and switches word wrap and dark and light by itself, while eight lights move on about 30 times a second.

| | 30 minutes, 19,231 changes |
| --- | --- |
| Crashes | 0 |
| Frames a second | 206 to 272 |
| Longest frame | 114 ms while starting, 82 ms after that, mostly 32 to 54 ms |
| Reading the song after a change, on another thread | 14 to 32 ms |
| Painting colours, problems, player and mixer | 10 to 18 ms |
| Memory | 299 MB in the first 3 minutes, level at 321 to 326 MB after about 10 |

These are the values of single reports about 3 minutes apart, except for the longest frame, the changes and the memory, which are of the whole run.

- **Right:** colours after emoji and Polish letters, wavy lines, the problem at the end of its line, lights that leave nothing behind, dark and light, and one undo for a change that the app makes.
- **The text after the test:** after the 30 minutes it was not as before. The test had typed below the last line, where Scintilla gives -1 for a place, and so did not delete its words again. This was shown in a run of its own. With that corrected, 61 rounds in 2 minutes left the text exactly as it was. The 30 minutes were not repeated.
- **Size:** the output folder of the test is 294 MB, not made smaller in any way.

**Weak for screen readers.** From its source (July 2026): the text, the selection, and the line or word at the caret can be read. Moving by word or line, finding text, and letters outside ASCII one by one do not work. The app has to provide these itself.

**For the app:**

- Check a place against the length of the text before every change.
- Clear lights over the whole text each time, because typing moves them.
- Use Cascadia Mono. Cascadia Code joins signs such as `>-`.
- Choose the first tab after the tabs are loaded, not before.
- Parts too short for their name show none, only the tooltip.
- Without word wrap, the scroll bar covers the last line, so the text needs room below it.

**Not known:** whether a touchpad was among what the owner tried.

**Not tried:** Polish letters from the keyboard (the PC has English and Russian), Narrator, other scaling than 100%, a second screen, and input for Chinese or Japanese.

## The real player: silent tests passed

On 30 December, with the player that the app will use, at volume 0. `noctave playtest` compares what the sound system was given with what the engine made.

- All 31 songs from start to end, eight at a time, in 366 s: no gaps, no restarts, no sample different, and the clock never went back.
- The first sound came after 830 ms at most (No Clock), the slowest bar took 561 ms (No Clock). The processor was 18% busy on average, 87% at most.
- In the test window the lights stayed on the notes that sound, also when the text above them changed.

**Not tried yet:** listening to it, changing headphones, sleep.
