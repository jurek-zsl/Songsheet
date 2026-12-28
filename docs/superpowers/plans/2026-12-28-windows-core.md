# Songsheet for Windows, part 1: proof, core and noctave.exe

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove that playing and editing work on a real Windows PC, then build `noctave.exe`: check, measure, save, import, play and the MCP server.

**Architecture:** The JavaScript engine runs unchanged in V8 through ClearScript. `Songsheet.Core` is plain .NET without any Windows code, so it is built and tested on the Mac as well as on Windows. `Songsheet.Windows` adds WASAPI and Media Foundation behind two small interfaces.

**Tech Stack:** C# on .NET 10, ClearScript 7.5.1.1, NAudio 3.4.0, xUnit v3, Node for the engine's own tests.

**Spec:** [2026-12-28-windows-app-design.md](../specs/2026-12-28-windows-app-design.md)

**What comes after:** the app has its own plan (`windows-app`: tabs, editor, panels, the pipe between app and `noctave.exe`, Connect, installer). It is written after Task 3, because Task 3 decides which editor it uses.

**Where each task runs:**

| Tasks | Where |
| --- | --- |
| 1, 4 to 12 | Mac or PC |
| 2, 3, 13, 14 | Windows PC |

**Gate:** Tasks 2 and 3 are the proof the spec asks for. If the PC is not connected yet, Tasks 4 to 11 may be done first, because they are needed whatever the proof says. Task 12 and everything after it waits for the gate.

## Global Constraints

- `Engine/`, `Starters/`, `Core/`, `App/`, `Tool/` and `docs/NOCTAVE.md` are not changed. No copy of the engine is committed.
- All projects: `net10.0`, `Nullable` on, `TreatWarningsAsErrors` on. No Windows-only call outside `Songsheet.Windows`.
- Exact package versions: `Microsoft.ClearScript.V8` 7.5.1.1 with the native packages `win-x64`, `win-arm64`, `osx-arm64`; `NAudio.Core` 3.4.0; `NAudio.Wasapi` **3.4.0**. NuGet shows `NAudio.Wasapi` 22.0.0 as newest; it is an old build with a wrong number (it needs NAudio.Core 2.2.0). Never update to it.
- Words shown to people are the ones in the Swift source, exactly, with "Mac" and "macOS" replaced by "PC" and "Windows".
- Places in a text are UTF-16 units, as in the engine and in .NET strings.
- Numbers are always read and written with `CultureInfo.InvariantCulture`.
- Songs: UTF-8 without a byte order mark. New files get LF; a file keeps the line endings it has.
- Sound: 44100 Hz, two sides. Loudness limits, file size limits and time limits are those in the Swift source.
- `SONGSHEET_HOME` moves settings and songs; `SONGSHEET_SILENT=1` plays at volume 0.
- Work happens on the branch `windows`. The repository is public, so pushing needs the owner's yes.

## Review Focus

1. **A PC that writes 1,5 instead of 1.5** (Polish, German): every number in output and in changed songs has a dot. Test in Tasks 4 and 10.
2. **A user folder with spaces and letters like `Zażółć`**: songs, sound files and exports work there. Test in Task 10.
3. **A song saved by an older Notepad, with a byte order mark**: it is no problem in the song, and places are not shifted by one. Test in Task 5.
4. **A target file that another program holds open**: a clear message, and the old file is untouched. Test in Task 8.
5. **The PC sleeps, or headphones are pulled out, while playing**: the music goes on at the same bar. Test in Task 12.

## File Structure

```
.gitattributes                        LF for everything the engine and tests read
Windows/
  Songsheet.slnx
  Directory.Build.props               shared settings; copies Engine, Starters and guide to the output
  Songsheet.Core/
    SongError.cs  Shipped.cs  Script.cs
    Report.cs                         records the reader gives
    Reader.cs                         reading and changing a song's text
    Places.cs  SafePath.cs  SongFile.cs  Starter.cs
    Materials.cs  SoundFiles.cs  SampleShelf.cs
    SoundBank.cs  SoundFont.cs  Sfz.cs
    Render.cs  WavWriter.cs  Exporter.cs  Exchange.cs
    Loudness.cs  Balance.cs  Measurements.cs
    Player.cs  ISoundOutput.cs
    AppLink.cs  McpServer.cs  McpTools.cs
  Songsheet.Windows/
    WasapiOutput.cs  MediaFiles.cs
  noctave/
    Program.cs  PlayTest.cs
  Tests/
    Songsheet.Core.Tests/             runs on Mac and Windows
    Songsheet.Windows.Tests/          runs on Windows
    compare.js                        sound of noctave against Node, sample by sample
  test.ps1
.github/workflows/windows.yml
docs/WINDOWS-PROOF.md                 what the proof measured
```

---

### Task 1: The engine runs in C#

**Files:**
- Create: `.gitattributes`, `Windows/Songsheet.slnx`, `Windows/Directory.Build.props`, `Windows/Songsheet.Core/{SongError,Shipped,Script}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/ScriptTests.cs`

**Interfaces — Produces:**
- `class SongError(string message) : Exception`
- `static class Shipped { string PathOf(string name); string Text(string name); string Guide(); }`, looking under `AppContext.BaseDirectory`
- `sealed class Script : IDisposable`
  - `Script(string[] files, string root)`, `ScriptObject Root`
  - `object? Call(ScriptObject target, string method, params object?[] arguments)`
  - `float[] Floats(object? value)`, `double[] Doubles(object? value)`, `int[] Ints(object? value)`, `byte[] Bytes(object? value)`
  - `ScriptObject Object()`, `ScriptObject Array(params object?[] items)`, `object Floats32(float[] values)`, `object Bytes8(byte[] values)`

- [ ] **Step 1: `.gitattributes`.** `text eol=lf` for `Engine/**`, `Starters/**`, `Tests/**`, `docs/**/*.md`, `*.cs`, `*.sh`; `binary` for `*.png`, `*.webp`. Check that `git status` shows no changed existing file.
- [ ] **Step 2: Write the failing tests**

```csharp
[Fact] void ReaderAnswers() {
    using var s = new Script(["tables", "reader", "pages"], "Pages");
    Assert.Contains("\"events\":3", (string)s.Call(s.Root, "report", "piano: C4 E4 G4")!);
}
[Fact] void ABarIsMade() {
    using var s = new Script(["tables", "reader", "instruments", "sound", "session"], "Studio");
    var whole = (ScriptObject)s.Call(s.Root, "Whole", "tempo 240\npiano: C4 E4 G4 .", s.Object(), -1, false)!;
    var bar = (ScriptObject)s.Call(whole, "next")!;
    var left = s.Floats(bar["L"]);
    Assert.Equal(44100, left.Length);
    Assert.True(left.Max(Math.Abs) > 0.01f);
}
[Fact] void WhatIsHandedOverIsPlainJavaScript() {   // host objects would hide their keys from the engine
    using var s = new Script(["tables", "reader", "pages"], "Pages");
    var o = s.Object(); o["a"] = s.Floats32([1f, 2f]);
    Assert.Equal([1f, 2f], s.Floats(o["a"]));
    Assert.Equal("a", s.Evaluate("(o) => Object.keys(o).join()", o));
}
[Fact] void AnErrorIsInWords() {
    using var s = new Script(["tables", "reader", "pages"], "Pages");
    var e = Assert.Throws<SongError>(() => s.Call(s.Root, "nothing"));
    Assert.StartsWith("The sound engine stopped:", e.Message);
}
```

- [ ] **Step 3: Run** `dotnet test Windows/Songsheet.slnx`. Expected: does not compile, `Script` is missing.
- [ ] **Step 4: Implement.** Also add `internal object? Evaluate(string function, params object?[] arguments)` with `InternalsVisibleTo` for the tests. Port `Core/Script.swift`. Typed arrays: `ITypedArray<T>.ToArray()` to read, `Write` to fill. Objects and arrays for the engine are always made inside JavaScript, never .NET objects. A missing shipped file gives `Songsheet is not complete: {name} is missing. Install it again.`
- [ ] **Step 5: Run again.** Expected: 4 passed.
- [ ] **Step 6: Commit** `Windows: the engine runs in V8 from C#`

---

### Task 2: Proof, playing (on the PC)

Throwaway. Lives in `Windows/Proof/Player` on the branch `windows-proof`, made from `windows` after Task 1 and never merged. Only the results are kept.

**Files:**
- Create: `docs/WINDOWS-PROOF.md`

- [ ] **Step 1: Get the PC ready.** Look for Git, Node, the .NET 10 SDK and the Visual Studio Build Tools. Tell the owner what is missing, with its size, and install only after a yes. Clone the repository.
- [ ] **Step 2: Write the program.** Uses `Script` from Task 1. One thread makes bars as in `Core/Player.swift` (reserve: 2.5 × slowest bar + 0.25 s, at least 0.4 s); `WasapiPlayerBuilder().WithDefaultDeviceStreamRouting().BuildAsync()` plays them at 44100 Hz float. It prints: bars, gaps, slowest bar in ms and in % of its length, processor name.
- [ ] **Step 3: Play from start to end, at volume 0:** Nerve Riot, Iron Weather, Glass Hornet, Lantern Moss. Passes if every song has **0 gaps** and **no bar takes more than 50%** of its length.
- [ ] **Step 4: Play Nerve Riot aloud** and ask the owner whether it sounds clean. While it plays, change the output device in Windows, then change back. Passes if the music goes on by itself.
- [ ] **Step 5: Publish self-contained for x64** and note the size, for the installer estimate in the spec.
- [ ] **Step 6: Write all numbers into `docs/WINDOWS-PROOF.md`** and commit that file to `windows`: `Windows: playing proved on a real PC`
- [ ] **Step 7: If it failed, stop.** Go back to the spec with the numbers.

---

### Task 3: Proof, the editor (on the PC)

Throwaway, `Windows/Proof/Editor`, same branch as Task 2.

- [ ] **Step 1: Write a WinUI 3 window** with `WinUIEdit` 0.0.5-prerelease holding Nerve Riot. Colours from `Pages.marks`, a squiggle and an end-of-line note for a made-up problem, word wrap on, and a rounded box (`INDIC_ROUNDBOX`) that moves over eight notes 30 times a second.
- [ ] **Step 2: Judge it with the owner.** Each line is pass or fail, written into `docs/WINDOWS-PROOF.md`:

| Check | Passes if |
| --- | --- |
| Typing while lights move | no letter arrives visibly late |
| Lights | no flicker, also with word wrap and while scrolling |
| Marks after emoji and `ż` in a comment above | stand on the right letters |
| Undo | one named change comes back as one step |
| 100%, 150%, 200% scaling, and moving to a second screen | text stays sharp |
| Touchpad scrolling | usable |
| Polish letters with AltGr, and the emoji panel | arrive |
| Dark and light | both readable |
| 30 minutes open with lights moving | no crash, memory steady |

- [ ] **Step 3: If any line fails,** do the same with `TextControlBox.WinUI.JuliusKirsch` 1.7.0. It has no call for lights or problems, so note how much drawing of our own it needs.
- [ ] **Step 4: Write the decision and why** into `docs/WINDOWS-PROOF.md`, correct "The editor" in the spec if it changed, and commit: `Windows: editor chosen`
- [ ] **Step 5: Show the owner the result.** This is the gate. The plan for the app is written now.

---

### Task 4: Reading and changing a song

**Files:**
- Create: `Windows/Songsheet.Core/{Report,Reader}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/ReaderTests.cs`

**Interfaces**
- Consumes: `Script`
- Produces:
  - `readonly record struct TextRange(int Start, int Length)`, `record TextChange(TextRange Range, string Text)`
  - `Report`, `Report.Problem`, `Report.Track`, `Report.Section`, `Report.Bus`, `Knob`, `Mark`, `Ink`, `BeatRow`, `Catalog`: the fields and computed members of `Core/Reader.swift`, in Pascal case. `int? Report.Place(string part)`
  - `sealed class Reader { static Reader Shared; Catalog Catalog; Report Read(string); bool IsScala(string); IReadOnlyList<Mark> Marks(string); TextChange? Put(string text, int part, Holder on, string word, KnobValue value); TextChange? SetTempo(string, int part, int tempo); TextChange? AddLine(string, int part, string line); TextChange? AddSound(string, int part, string name); TextChange? Step(string, int track, int bar, BeatStep step); IReadOnlyList<BeatRow> Beat(string, int part, int bar); string Taste(string, string sound, string kit = ""); }`, safe to call from any thread
  - `static (int Line, int Column) LineAndColumn(this string text, int at)`

- [ ] **Step 1: Write the failing tests.** Port `testReaderSaysWhatAndWhere`, `testPartsAreFoundByNameAndNumber`. Add:

```csharp
[Fact] void PlacesAreRightAfterEmojiAndWithWindowsLines() {
    var text = "// 🎹 ż\r\npiano: C4 H9";
    var p = Assert.Single(Reader.Shared.Read(text).Problems);
    Assert.Equal((2, 11), text.LineAndColumn(p.Start));
}
[Fact] void NumbersHaveADotOnAPolishPC() {
    CultureInfo.CurrentCulture = new("pl-PL");
    var text = "piano: C4";
    var c = Reader.Shared.Put(text, 0, Holder.Track(0), "volume", KnobValue.Number("62.5"))!;
    var now = text.Remove(c.Range.Start, c.Range.Length).Insert(c.Range.Start, c.Text);
    Assert.Contains("volume 62.5", now);
    Assert.Empty(Reader.Shared.Read(now).Problems);
}
[Fact] void ClickingAStepChangesTheLine() {
    var c = Reader.Shared.Step("kick: x . . .", 0, 0, BeatStep.Next(1));
    Assert.NotNull(c);
}
```

- [ ] **Step 2: Run** `dotnet test Windows/Songsheet.slnx --filter ReaderTests`. Expected: does not compile.
- [ ] **Step 3: Implement** from `Core/Reader.swift`. `System.Text.Json` with camel case for the report; one `Script` behind a lock; removing a word hands `null` to the engine.
- [ ] **Step 4: Run.** Expected: all pass.
- [ ] **Step 5: Commit** `Windows: reading and changing songs`

---

### Task 5: Places, safe paths, song files, starters

**Files:**
- Create: `Windows/Songsheet.Core/{Places,SafePath,SongFile,Starter}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/{SafePathTests,SongFileTests,StarterTests}.cs`

**Interfaces — Produces:**
- `static class Places { string Support; string Songs {get; set;}; string UsualSongs; string EarlierVersions; }`. Usual songs: `Music\Songsheet`. Support: `%LOCALAPPDATA%\Songsheet`. With `SONGSHEET_HOME`: that folder, and `Songs` in it. Read on every call, not kept.
- `static class SafePath { string Real(string path); bool IsInside(string path, string folder); string Clean(string name); string Expand(string path); }`
- `record SongFile(string Text, bool Crlf) { static SongFile Read(string path); static void Write(string path, string text, bool crlf); static void KeepVersion(string path); }`. `Text` always has LF and no byte order mark.
- `record Starter(string Name, string About, string Text, Shelf Shelf) { static IReadOnlyList<Starter> All; }`

- [ ] **Step 1: Write the failing tests.** Port `testOnlyInsideTheFolder` and `testStartersAreAllThere`. Link tests are skipped with a message if the PC does not allow making links. Add:

```csharp
[Theory]
[InlineData("CON")] [InlineData("nul.song")] [InlineData("COM1")] [InlineData("LPT9.txt")]
void DeviceNamesAreChanged(string name) => Assert.StartsWith("_", SafePath.Clean(name));

[Theory]
[InlineData("a:b?c*", "a-b-c-")] [InlineData("song. ", "song")] [InlineData("..hidden", "hidden")] [InlineData("<x>|\"", "-x---")]
void NamesAreCleaned(string given, string wanted) => Assert.Equal(wanted, SafePath.Clean(given));

[Fact] void HiddenStreamsAreOutside() => Assert.False(SafePath.IsInside(Path.Combine(songs, "a.song:b.song"), songs));

[Fact] void AByteOrderMarkIsNotInTheText() {
    File.WriteAllBytes(file, [0xEF, 0xBB, 0xBF, .. "piano: C4\r\n"u8]);
    var song = SongFile.Read(file);
    Assert.Equal("piano: C4\n", song.Text);
    Assert.True(song.Crlf);
}
[Fact] void LineEndingsStay() {
    SongFile.Write(file, "a\nb\n", crlf: true);
    Assert.Equal("a\r\nb\r\n"u8.ToArray(), File.ReadAllBytes(file));
}
[Fact] void TheVersionBeforeIsKept()   // one file in EarlierVersions, with the old text
```

On Windows only: `IsInside` ignores upper and lower case, follows a junction (`mklink /J`), and refuses `\\?\` and `\\.\` paths.

- [ ] **Step 2: Run.** Expected: does not compile.
- [ ] **Step 3: Implement.** `Real` follows links in every folder above the file, also for a file that does not exist yet, at most 40 links, as `URL.real` in `Core/Samples.swift`. `Clean` keeps at most 80 characters. Files are written beside the target and moved over it.
- [ ] **Step 4: Run.** Expected: all pass, 31 starters.
- [ ] **Step 5: Commit** `Windows: folders, safe paths and song files`

---

### Task 6: Your own sound files and scales

**Files:**
- Create: `Windows/Songsheet.Core/{Materials,SoundFiles,SampleShelf}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/SampleShelfTests.cs`

**Interfaces**
- Consumes: `Reader`, `SafePath`, `Script`
- Produces:
  - `record Wave(float[] Left, float[] Right)`; `sealed class Materials { Dictionary<string, Wave> Waves; Dictionary<string, SoundBank> Banks; Dictionary<string, string> Scales; ScriptObject Hand(Script script); }`
  - `interface ISoundFiles { Wave Read(string path); double RateOf(string path); void SaveM4a(string path, IEnumerable<(float[] Left, float[] Right)> bars, long frames); }`
  - `class PlainFiles : ISoundFiles`: wav and AIFF with NAudio.Core; `SaveM4a` throws `SongError("m4a files can only be made on Windows.")`
  - `sealed class SampleShelf(ISoundFiles files) { (Materials Materials, IReadOnlyDictionary<string, string> Missing) Open(Report report, string? beside, IReadOnlyList<string>? inside = null); }`. `inside` null means anywhere.

`SoundBank` is an empty record here and is filled in Task 7.

- [ ] **Step 1: Write the failing tests.** Port `testSoundFiles` and `testScalaFiles`. Test sounds are written by the test with NAudio's `WaveFileWriter`. Add:

```csharp
[Fact] void ASoundOf48000BecomesOneOf44100()   // 1 s, 440 Hz at 48000 → 44100 ± 2 frames, still 440 Hz ± 0.5
[Fact] void AnAiffIsRead()                      // same sound as wav, every sample equal
[Fact] void WindowsPathsWork()                  // Windows only: "sample a: " + full path with backslashes, nothing missing
```

- [ ] **Step 2: Run.** Expected: does not compile.
- [ ] **Step 3: Implement.** Port `SampleShelf` with its cache by path and time of change. Sound goes through sixteen bits, as in `Samples.read`. One side becomes two. Other rates: `WdlResamplingSampleProvider`. At most 600 s. `Hand` builds the object that `Script.hand` in Swift builds, with the same key names.
- [ ] **Step 4: Run.** Expected: all pass.
- [ ] **Step 5: Commit** `Windows: own sound files and scales`

---

### Task 7: SoundFont and SFZ

**Files:**
- Create: `Windows/Songsheet.Core/{SoundBank,SoundFont,Sfz}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/SoundBankTests.cs`

**Interfaces — Produces:** `record struct Zone` and `record SoundBank(IReadOnlyList<Zone> Zones, IReadOnlyList<float[]> Recordings, string Name)` with the fields and starting values of `Core/SoundBank.swift`; `static SoundBank SoundBank.Read(string path, string choice, ISoundFiles files, Func<string, bool> allowed)`; `static (string Path, string Choice)? SoundBank.Split(string words)`

- [ ] **Step 1: Write the failing tests**

```csharp
[Theory]
[InlineData("~/Sounds/piano.sf2 Grand Piano", "~/Sounds/piano.sf2", "Grand Piano")]
[InlineData(@"C:\My Music\piano.sf2", @"C:\My Music\piano.sf2", "")]
[InlineData("harp/harp.sfz", "harp/harp.sfz", "")]
void PathAndChoice(string given, string path, string choice) => Assert.Equal((path, choice), SoundBank.Split(given));

[Fact] void ASoundFontHasItsZones()       // a two-sample .sf2 made in the test, laid out as in Tests/js/banks.js: soft zone 0–90 with loop, hard zone 91–127
[Fact] void AnUnknownSoundIsNamed()       // message matches: no sound "Trumpet" in it. It has 2: 0 Tone, 7 Short One
[Fact] void PackedFontsAreRefused()       // .sf3: "SF3 files are packed SoundFonts, which cannot be read here. Save it as .sf2 first."
[Fact] void DamagedFilesNeverCrash()      // 500 random damages of the font, fixed seed: a SongError or a bank, each under 1 s
[Fact] void AnSfzCannotReachOutside()     // sample=..\..\secret.wav with allowed = inside only → SongError
```

- [ ] **Step 2: Run.** Expected: fail.
- [ ] **Step 3: Implement** by porting `Core/SoundBank.swift` function by function. SFZ files use `\` and `/` in sample names; both work on both systems. Every read is checked against the file's length.
- [ ] **Step 4: Run.** Expected: all pass. The tuning is checked in Task 11 with `banks.js`.
- [ ] **Step 5: Commit** `Windows: SoundFont and SFZ instruments`

---

### Task 8: Saving songs

**Files:**
- Create: `Windows/Songsheet.Core/{Render,WavWriter,Exporter,Exchange}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/ExporterTests.cs`

**Interfaces**
- Consumes: `Script`, `Materials`, `Reader`, `ISoundFiles`
- Produces:
  - `sealed class Render(string text, Materials materials, int? place = null, bool stems = false) : IDisposable { int Bars; RenderBar? Next(); }`, `record RenderBar(float[] Left, float[] Right, int Place, IReadOnlyList<(string Name, float[] Left, float[] Right)> Stems)`
  - `enum ExportKind { M4a, Wav, Tracks, Mid, MusicXml }`
  - `sealed class Exporter(ISoundFiles files) { string Save(string text, Materials materials, ExportKind kind, string target, bool replacing = false, int? place = null, Action<double>? progress = null, CancellationToken cancel = default); }`, giving the path it saved to
  - `static class Exchange { byte[] Midi(string text, Materials m); byte[] Sheet(string text, Materials m, string title); (string Text, IReadOnlyList<string> Said) Song(byte[] midi, string name); }`

- [ ] **Step 1: Write the failing tests.** Port `testWavIsCompleteAndNeverReplacesAFile`, `testCancellingLeavesNothing` (`OperationCanceledException`), `testNotesInAndOut` without the keyboard line, and the tracks half of `testTracksAndMusicFile`. Add:

```csharp
[Fact] void AFileHeldOpenIsLeftAlone() {   // Windows only
    File.WriteAllText(target, "old");
    using (File.Open(target, FileMode.Open, FileAccess.Read, FileShare.Read)) {
        var e = Assert.Throws<SongError>(() => exporter.Save(tiny, new(), ExportKind.Wav, target, replacing: true));
        Assert.Equal("a.wav is open in another program. Close it there, or choose another name.", e.Message);
    }
    Assert.Equal("old", File.ReadAllText(target));
    Assert.Single(Directory.GetFileSystemEntries(folder));   // nothing half made
}
```

- [ ] **Step 2: Run.** Expected: does not compile.
- [ ] **Step 3: Implement.** Rounding to sixteen bits is `floor(clamp(x) * 32767 + 0.5)` in double, as in `WavWriter.bytes`. Files are made in a hidden folder beside the target and moved. Room on the disk is checked first with the Swift numbers.
- [ ] **Step 4: Run.** Expected: all pass.
- [ ] **Step 5: Commit** `Windows: saving wav, tracks, MIDI and MusicXML`

---

### Task 9: Measuring

**Files:**
- Create: `Windows/Songsheet.Core/{Loudness,Balance,Measurements}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/MeasureTests.cs`

**Interfaces — Produces:** `record Measurements(...)` with the fields of `Core/Measure.swift`; `static Measurements Measurements.Measure(string text, Materials materials, int? place = null, CancellationToken cancel = default)`; `string ToJson(bool indented)`

- [ ] **Step 1: Write the failing tests.** Port `testLoudnessOfATone` (-20 LUFS ± 0.1) and `testMeasuring`. Add:

```csharp
[Fact] void TheJsonHasTheSameNamesAsOnTheMac() {
    var json = Measurements.Measure(tiny, new()).ToJson(false);
    foreach (var key in new[] { "seconds", "loudness_lufs", "true_peak_db", "clipped_samples", "balance_percent", "start_seconds", "sounding_percent" })
        Assert.Contains($"\"{key}\":", json);
}
```

- [ ] **Step 2: Run.** Expected: does not compile.
- [ ] **Step 3: Implement.** Port the filters with the exact constants. `vDSP` becomes a plain 4096-point real FFT of our own. Values that are nil in Swift are left out of the JSON.
- [ ] **Step 4: Compare with the Mac app:** measure five starters (First Steps, Night Shift, Nerve Riot, Iron Weather, Small Hours) with both tools. Every number agrees to 0.1. Put the check into the test as fixed values from the Mac.
- [ ] **Step 5: Commit** `Windows: measuring songs`

---

### Task 10: The command line tool

**Files:**
- Create: `Windows/noctave/Program.cs`, `Windows/Tests/compare.js`
- Test: `Windows/Tests/Songsheet.Core.Tests/ToolTests.cs`

**Interfaces — Consumes:** everything above. **Produces:** `noctave guide | check | measure | save | import`, with the words, output and exit codes of `Tool/main.swift`. `play`, `playtest` and `mcp` come in Tasks 11 and 13.

- [ ] **Step 1: Write the failing tests.** They start the built program.

```csharp
[Fact] void CheckGivesTheProblemAndExitCode1()     // "…a.song:1: " and "1 problems", exit code 1
[Fact] void NumbersHaveADotOnAPolishPC()           // DOTNET culture pl-PL: check prints "2.0 seconds"
[Fact] void FoldersWithSpacesAndPolishLetters()    // home\Zażółć gęślą\moja piosenka.song → save out.wav there; file exists, path printed right
[Fact] void OutputIsUtf8WithoutMark()              // guide: first bytes are "# Noctave 2.0", text equals docs/NOCTAVE.md
[Fact] void ImportNeverReplaces()                  // second import to the same file: "is there already.", exit code 1
```

- [ ] **Step 2: Run.** Expected: fail, no program.
- [ ] **Step 3: Implement.** Output is UTF-8 without a mark, lines end with LF.
- [ ] **Step 4: Write `compare.js <path to noctave>`.** For each song in `Starters/`, four at a time: `save` as tracks, make the same with `Studio().Whole(text, {}, -1, true)` in Node, round as `WavWriter.bytes`, and compare `everything.wav` and each track. File names follow `Exporter.stemName`. Fails if a length differs, a file is missing or extra, or any sample differs by more than 1. Prints one line for each song and `sound ok, N files`.
- [ ] **Step 5: Run** `node Windows/Tests/compare.js <noctave>`. Expected: `sound ok, 690 files`.
- [ ] **Step 6: Commit** `Windows: noctave.exe, with the sound checked against Node`

---

### Task 11: The MCP server

**Files:**
- Create: `Windows/Songsheet.Core/{AppLink,McpServer,McpTools}.cs`
- Modify: `Windows/noctave/Program.cs` (add `mcp`), `Tests/js/mcp.js` and `Tests/js/banks.js` (see Step 1)
- Test: `Tests/js/mcp.js`, `Windows/Tests/Songsheet.Core.Tests/McpTests.cs`

**Interfaces — Produces:**
- `record LinkRequest`, `record LinkReply`: as in `Core/AppLink.swift`, same JSON
- `interface IAppLink { LinkReply? Ask(LinkRequest request); LinkReply Need(LinkRequest request); }`; `Ask` gives null if the app is not running. `class NoApp : IAppLink`: `Need` throws `SongError("The Songsheet app is not running.")`. The real pipe comes with the app.
- `sealed class McpServer(McpTools tools, Action<byte[]> output) { void Take(string line); void Finish(); static void Run(); }`

- [ ] **Step 1: Make the two shared tests run on Windows,** still passing on the Mac: `banks.js` takes the tool as its first argument, as `mcp.js` does. In `mcp.js`, `Songs/` in the "Sly" check accepts both slashes, `/etc/hosts` stays, and the link test is skipped with a message if Windows does not allow links.
- [ ] **Step 2: Write the failing C# tests**

```csharp
[Fact] void EditsWorkInAFileWithWindowsLines() {
    File.WriteAllText(song, "tempo 120\r\npiano: C4\r\n");
    Call("edit_song", new { path = "a", edits = new[] { new { old = "tempo 120\npiano: C4", @new = "tempo 90\npiano: D4" } } });
    Assert.Equal("tempo 90\r\npiano: D4\r\n", File.ReadAllText(song));
}
[Fact] void PathsAreReadInEveryForm()        // "a", "a.song", "sub/a", @"sub\a", the whole path, other upper and lower case on Windows
[Fact] void ToolsAreTheSameAsOnTheMac()      // names, words and schemas of tools/list equal Windows/Tests/tools.json, made once from the Mac's noctave
[Fact] void ACancelledCallGivesNoAnswer()
```

- [ ] **Step 3: Run.** Expected: fail.
- [ ] **Step 4: Implement** from `Core/MCPServer.swift` and `Core/MCPTools.swift`. JSON with `UnsafeRelaxedJsonEscaping`. Nothing but messages goes to standard output. Version 2.0 comes from the assembly.
- [ ] **Step 5: Run** the C# tests, `node Tests/js/mcp.js <noctave>` and `node Tests/js/banks.js <noctave>`. Expected: all pass. On the Mac, `Scripts/test.sh` still passes.
- [ ] **Step 6: Commit** `Windows: the MCP server`

---

### Task 12: Playing

Waits for the gate after Task 3.

**Files:**
- Create: `Windows/Songsheet.Core/{ISoundOutput,Player}.cs`
- Test: `Windows/Tests/Songsheet.Core.Tests/PlayerTests.cs` with a `FakeOutput` whose clock the test moves by hand

**Interfaces — Produces:**
- `delegate void FillSound(Span<float> leftRight);`
- `interface ISoundOutput : IDisposable { bool Open(FillSound fill); long Heard { get; } float Volume { set; } event Action? Lost; void Close(); }`. `Heard` counts samples heard since `Open`.
- `sealed class Player(Func<ISoundOutput> outputs, bool silent)` with `Play(Song song, int from = 0)`, `Change(Song song, int? jump = null)`, `Stop()`, `Finish()`, `Moment? Now()`, `Counts Counts`, `bool IsPlaying`, `event Action<string>? Failed`; nested `Song`, `Bar`, `Light`, `Moment`, `Counts` as in `Core/Player.swift`

- [ ] **Step 1: Write the failing tests**

```csharp
[Fact] void WhatIsHeardIsWhatWasMade()             // 20 bars, every sample equal to Studio().Live in order
[Fact] void AChangeJoinsAtTheNextBarNotMadeYet()   // bars already made keep version 1, then only version 2, no gap
[Fact] void ALoopStaysInItsPart()
[Fact] void ALateBarIsCountedAsAGap()              // the clock jumps over the end: Gaps == 1, playing goes on
[Fact] void ALostOutputGoesOnAtTheSamePlace()      // Lost in the middle of bar 5: next sample heard is the next one of bar 5; Restarts == 1
[Fact] void NoOutputForAWhile()                    // Open gives false three times, then true: goes on at the same place
[Fact] void StoppingFadesOut()                     // volume goes to 0 in ten steps before Close
[Fact] void NowMatchesTheClock()                   // half way through bar 3: Bar.Number == 3, Through ≈ 0.5
```

- [ ] **Step 2: Run.** Expected: does not compile.
- [ ] **Step 3: Implement** from `Core/Player.swift`, with the numbers measured in Task 2. One thread of its own, above normal priority, makes bars. `fill` runs on the sound system's thread: it only copies from finished bars, takes no lock that the maker holds while making, and allocates nothing.
- [ ] **Step 4: Run.** Expected: all pass, 20 times in a row.
- [ ] **Step 5: Commit** `Windows: the player`

---

### Task 13: Windows sound (on the PC)

**Files:**
- Create: `Windows/Songsheet.Windows/{WasapiOutput,MediaFiles}.cs`, `Windows/noctave/PlayTest.cs`
- Modify: `Windows/noctave/Program.cs` (`play`, `playtest`, and `MediaFiles` instead of `PlainFiles`)
- Test: `Windows/Tests/Songsheet.Windows.Tests/{MediaFilesTests,WasapiTests}.cs`

**Interfaces — Consumes:** `ISoundOutput`, `ISoundFiles`. **Produces:** `WasapiOutput : ISoundOutput`, `MediaFiles : ISoundFiles`

- [ ] **Step 1: Write the failing tests**

```csharp
[Fact] void AnM4aIsAsLongAsItsSong()       // difference under 4096 frames, as testTracksAndMusicFile
[Fact] void TheM4aHasTheBestRateWindowsGives()   // equals MediaFoundationEncoder.GetEncodeBitrates(AAC, 44100, 2).Max()
[Fact] void Mp3AndM4aCanBeSamples()        // made with MediaFoundationEncoder, read back, 440 Hz ± 0.5
[Fact] void AnAiffIsReadToo()              // goes to PlainFiles
[Fact] void ATextFileIsNotASound()         // "this is not a sound file Windows can read."
[Fact] void TheClockRuns()                 // silent, 2 s: Heard is 88200 ± 4410 and never goes back
```

- [ ] **Step 2: Run.** Expected: does not compile.
- [ ] **Step 3: Implement.** `WasapiPlayerBuilder().WithDefaultDeviceStreamRouting().WithMmcssThreadPriority("Pro Audio").BuildAsync()`. `PlaybackStopped` with an error raises `Lost`. `playtest song seconds` compares what `fill` gave with what was made and prints gaps, slowest bar and whether any sample differs.
- [ ] **Step 4: Run** the tests, then `noctave playtest` for all 31 songs from start to end, eight at a time. Expected: no gaps, no sample different. If eight at once give gaps, run that song alone before calling it a failure.
- [ ] **Step 5: With the owner:** `noctave play` Nerve Riot aloud; pull out and plug in headphones; put the PC to sleep and wake it. The music goes on at the same bar each time. Write what was seen into `docs/WINDOWS-PROOF.md`.
- [ ] **Step 6: Commit** `Windows: sound through WASAPI, m4a and mp3 files`

---

### Task 14: One command for all tests, and GitHub

**Files:**
- Create: `Windows/test.ps1`, `.github/workflows/windows.yml`
- Modify: `docs/DESIGN.md` (a section "Windows": the pieces, how it is checked, what is not tested)

- [ ] **Step 1: `Windows/test.ps1`.** Builds Release, then runs at the same time, as `Scripts/test.sh` does: `dotnet test`, and in Node `same wild words tuning time play instruments mix midi sounds pieces pages guide`, `mcp` and `banks` with the built tool. `-Sound` adds `compare.js`. Prints `ok` or `FAILED` for each and gives exit code 1 if any failed.
- [ ] **Step 2: Run** `Windows/test.ps1 -Sound` on the PC. Expected: every line `ok`.
- [ ] **Step 3: Break it on purpose** (change one expected number), see `FAILED` and exit code 1, and put it back.
- [ ] **Step 4: `windows.yml`,** on `windows-latest`, for changes in `Windows/`, `Engine/`, `Starters/`, `Tests/js/`: `test.ps1 -Sound` without the tests that need a sound device (trait `Device`), then publish `noctave` for `win-x64` and `win-arm64` as artifacts.
- [ ] **Step 5: Write the section in `docs/DESIGN.md`.** It says plainly that ARM64 is built and not tested.
- [ ] **Step 6: Commit** `Windows: tests with one command, and on GitHub`
- [ ] **Step 7: Ask the owner** before pushing. The workflow runs for the first time after that; look at its result before calling this plan done.
