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

## The editor

Not tried yet.
