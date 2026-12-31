using System.IO.Enumeration;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Songsheet.Core;

/// <summary>What an AI can do with songs. Files are only reached in the songs folder, or when the user has them open in the app.</summary>
public sealed class McpTools(ISoundFiles files, IAppLink app)
{
    public const string Instructions =
        "Songsheet plays music that is written as text, in a language called Noctave. When the user asks for music, you compose it " +
        "yourself: writing a song is writing text, like writing a small program, and you choose the chords, melody, beat and sounds. " +
        "No score is needed from the user. Many kinds of music are possible: other tunings and metres, orchestra, songs with words; " +
        "list_songs names a starter for each kind, and read_song shows how it is written. Read the guide before you write: call noctave_guide first. Then create_song, read what it says about problems, and fix them until there are none. You cannot hear " +
        "the result, so call measure_song and judge the numbers, and say to the user that you judged by measurement. play_song lets the " +
        "user hear it; while it plays, edit_song is heard from the next bar on. Write original music: never recreate an existing melody.";
    public const string GuideAddress = "noctave://guide";
    public static JsonObject GuideResource() => new() { ["uri"] = GuideAddress, ["name"] = "noctave-guide", ["title"] = "Noctave language guide", ["mimeType"] = "text/markdown" };

    private static JsonObject Tool(string name, string title, string about, JsonObject? properties = null, string[]? needs = null, bool reads = false) => new()
    {
        ["name"] = name,
        ["title"] = title,
        ["description"] = about,
        ["inputSchema"] = Shape(properties ?? [], needs ?? []),
        ["annotations"] = new JsonObject { ["title"] = title, ["readOnlyHint"] = reads, ["destructiveHint"] = false, ["idempotentHint"] = reads, ["openWorldHint"] = false },
    };
    private static JsonObject Shape(JsonObject properties, string[] needs) => new()
    {
        ["type"] = "object", ["properties"] = properties, ["required"] = new JsonArray([.. needs.Select(n => JsonValue.Create(n))]), ["additionalProperties"] = false,
    };
    private static JsonObject Words(string about) => new() { ["type"] = "string", ["description"] = about };
    private const string SongAbout = "The song's file: a name in the songs folder such as \"Rainy Day.song\", or a whole path.";
    private const string PartAbout = "Only this part: its name, or its number in the play line, counted from 1.";
    private const string TextAbout = "Noctave text that is not in a file.";

    public static JsonArray List() =>
    [
        Tool("noctave_guide", "Read the language guide", "The whole guide to Noctave, the language songs are written in: every rule, sound, effect and limit, with examples. Read it before writing a song.", reads: true),
        Tool("list_sounds", "List sounds", "All instruments, drums, drum kits, hand drums, effects with their ranges, words, chords, ways to play a note, scales, tunings and named rhythms, in short form.", reads: true),
        Tool("list_songs", "List songs", "The songs in the songs folder, the songs open in the app, and the starter songs that come with it.", reads: true),
        Tool("read_song", "Read a song", "The text of a song. Give either path or starter.", new() { ["path"] = Words(SongAbout), ["starter"] = Words("The name of a starter song, from list_songs.") }, reads: true),
        Tool("check_song", "Check a song", "Reads a song and gives every problem with its line and column, the length, and the parts. Give either path or text.", new() { ["path"] = Words(SongAbout), ["text"] = Words(TextAbout) }, reads: true),
        Tool("create_song", "Create a song", "Makes a new .song file in the songs folder from text that you wrote in Noctave, and checks it. It never replaces a file.",
            new() { ["name"] = Words("The name of the song, without folders."), ["text"] = Words("The whole song in Noctave.") }, ["name", "text"]),
        Tool("edit_song", "Edit a song", "Changes a song and checks it. Give edits, or text for the whole song. If the song is open in the app, the change appears there, can be undone, and is heard from the next bar on if it is playing. The version before the change is kept in Songsheet's folder \"Earlier versions\".",
            new()
            {
                ["path"] = Words(SongAbout),
                ["text"] = Words("The whole new text, in place of the old."),
                ["edits"] = new JsonObject
                {
                    ["type"] = "array",
                    ["description"] = "Small changes, made in order. Each old text must be in the song exactly once.",
                    ["items"] = Shape(new() { ["old"] = Words("The text to replace."), ["new"] = Words("What takes its place.") }, ["old", "new"]),
                },
            }, ["path"]),
        Tool("measure_song", "Measure a song", "Renders a song without playing it and measures it, because you cannot hear it: length; loudness in LUFS (streaming services play at about -14, quiet music sits near -20); true peak; clipped samples; how the energy is spread from deep to bright in percent; stereo width (0 is mono, above 1 is mostly sides); the same for each part; and the level of each track before reverb and master. A track more than 20 dB below the others is hardly heard.",
            new() { ["path"] = Words(SongAbout), ["text"] = Words(TextAbout), ["part"] = Words(PartAbout) }, reads: true),
        Tool("render_song", "Save as a sound, MIDI or sheet music file", "Saves a song as a sound file, a MIDI file or MusicXML (sheet music for notation programs) in the folder Renders inside the songs folder. It never replaces a file.",
            new()
            {
                ["path"] = Words(SongAbout),
                ["format"] = new JsonObject
                {
                    ["type"] = "string", ["enum"] = new JsonArray([.. kinds.Keys.Select(k => JsonValue.Create(k))]),
                    ["description"] = "m4a is small, wav is full quality, loop is a wav of one round (of the part, or of the whole song) that repeats without a seam and has loop points for samplers and games, tracks is a folder with one wav for each track, mid and musicxml hold the notes of the whole song without its sound and recordings. m4a if left out.",
                },
                ["part"] = Words(PartAbout),
            }, ["path"]),
        Tool("import_midi", "Make a song from a MIDI file", "Reads a .mid file in the songs folder and makes a new song from it, as Noctave text with tempo, bars, parts, sounds and lines. Only for music that the user may use.",
            new() { ["path"] = Words("The MIDI file: a name in the songs folder, or a whole path inside it."), ["name"] = Words("The name of the new song. The name of the file if left out.") }, ["path"]),
        Tool("open_song", "Open in the app", "Shows a song in the Songsheet app. Starts the app if needed.", new() { ["path"] = Words(SongAbout) }, ["path"]),
        Tool("play_song", "Play in the app", "Plays a song aloud in the Songsheet app, for the user to hear. It goes round and round until it is stopped. Starts the app if needed.",
            new()
            {
                ["path"] = Words(SongAbout), ["part"] = Words("Start from this part: its name, or its number in the play line, counted from 1."),
                ["loop"] = new JsonObject { ["type"] = "boolean", ["description"] = "Play only that part, again and again." },
            }, ["path"]),
        Tool("stop_playing", "Stop", "Stops the music in the app."),
        Tool("playing_now", "What is playing", "Whether the app is running, which songs are open in it, and what it is playing.", reads: true),
    ];

    private static readonly OrderedDictionary<string, ExportKind> kinds = new()
    {
        ["m4a"] = ExportKind.M4a, ["wav"] = ExportKind.Wav, ["loop"] = ExportKind.Loop, ["tracks"] = ExportKind.Tracks, ["mid"] = ExportKind.Mid, ["musicxml"] = ExportKind.MusicXml,
    };
    public static IReadOnlySet<string> Names { get; } = List().Select(t => t!["name"]!.GetValue<string>()).ToHashSet();

    private const double Longest = 900;
    private readonly SampleShelf shelf = new(files);

    /// <summary>The arguments of one call.</summary>
    private readonly record struct Given(JsonElement All)
    {
        public JsonElement? this[string key] => All.ValueKind == JsonValueKind.Object && All.TryGetProperty(key, out var value) && value.ValueKind != JsonValueKind.Null ? value : null;

        public string? Say(string key) => this[key] switch
        {
            null => null,
            { ValueKind: JsonValueKind.String } text => text.GetString(),
            { ValueKind: JsonValueKind.Number } number when key == "part" && number.TryGetInt32(out var n) => $"{n}",
            _ => throw new SongError($"{key} must be text."),
        };
        public string Need(string key) => Say(key) ?? throw new SongError($"{key} is missing.");
    }

    public string Call(string name, JsonElement arguments, CancellationToken cancel)
    {
        var given = new Given(arguments);
        switch (name)
        {
            case "noctave_guide": return Shipped.Guide() + "\nNow you can write songs yourself: compose the text, then call create_song.\n";
            case "list_sounds": return Sounds();
            case "list_songs": return ListSongs();
            case "read_song":
                if (given.Say("starter") is not { } starter) return ReadText(Find(given.Need("path")));
                return Starter.All.FirstOrDefault(s => s.Name.Equals(starter, StringComparison.OrdinalIgnoreCase))?.Text
                    ?? throw new SongError($"There is no starter called \"{starter}\". The starters are: {string.Join(", ", Starter.All.Select(s => s.Name))}.");
            case "check_song":
            {
                var (text, folder) = Source(given);
                var report = Reader.Shared.Read(text);
                return Describe(report, text, shelf.Open(report, folder, [Places.Songs]).Missing);
            }
            case "create_song":
            {
                var text = given.Need("text");
                return $"Created {Create(given.Need("name"), text)}\n{Describe(text)}";
            }
            case "edit_song":
            {
                var file = Find(given.Need("path"));
                var text = Edited(ReadText(file), given);
                WriteText(file, text);
                return $"Saved {file}\n{Describe(text)}";
            }
            case "measure_song":
            {
                var (text, folder) = Source(given);
                var (report, materials, missing) = Ready(text, folder);
                List<string> lines = [Measurements.Measure(text, materials, PlaceOf(given.Say("part"), report), cancel).ToJson(indented: false)];
                if (report.Problems.Count > 0) lines.Add($"The song has {report.Problems.Count} problems; call check_song.");
                return string.Join('\n', [.. lines, .. missing]);
            }
            case "render_song": return RenderSong(given, cancel);
            case "import_midi": return ImportMidi(given);
            case "open_song":
            {
                var file = Find(given.Need("path"));
                app.Need(new(LinkAction.Open) { Path = file });
                return $"{Path.GetFileName(file)} is open in Songsheet.";
            }
            case "play_song":
            {
                var file = Find(given.Need("path"));
                var text = ReadText(file);
                var report = Reader.Shared.Read(text);
                if (report.Events == 0) throw NoMusic(report, text);
                var place = PlaceOf(given.Say("part"), report);
                bool? loop = given["loop"]?.ValueKind switch { JsonValueKind.True => true, JsonValueKind.False => false, _ => null };
                app.Need(new(LinkAction.Play) { Path = file, Place = place, Loop = loop });
                return $"Playing {Path.GetFileName(file)}{(place is { } p ? $" from {NameAt(report, p)}" : "")}. It goes on until it is stopped.";
            }
            case "stop_playing": return app.Ask(new(LinkAction.Stop)) is null ? "The app is not running, so nothing is playing." : "Stopped.";
            case "playing_now":
            {
                if (app.Ask(new(LinkAction.Status)) is not { } state) return "The app is not running.";
                var open = state.Open is { Count: > 0 } all ? string.Join(", ", all) : "none";
                return $"Open songs: {open}\n" + (state.Playing is { } now
                    ? $"Playing {now.Song}: {(now.Part.Length == 0 ? "" : now.Part + ", ")}bar {now.Bar} of {now.Bars}{(now.Looping ? ", this part again and again" : "")}"
                    : "Nothing is playing.");
            }
            default: throw new SongError($"There is no tool called {name}.");
        }
    }

    // songs, and the parts of them

    /// <summary>A song from a file, or text on its own.</summary>
    private (string Text, string Folder) Source(Given given)
    {
        if (given.Say("text") is { } text) return (text, Places.Songs);
        var file = Find(given.Say("path") ?? throw new SongError("Give a path or a text."));
        return (ReadText(file), Path.GetDirectoryName(file)!);
    }

    private static string NameAt(Report report, int place) => report.Sections[report.Order[place]].Name;

    private static int? PlaceOf(string? part, Report report) => part is null ? null : report.Place(part)
        ?? throw new SongError($"There is no part called \"{part}\" in the play line. The parts are: {string.Join(", ", report.Order.Select(i => report.Sections[i].Name))}.");

    private static SongError NoMusic(Report report, string text) => new("There is no music in this song yet.\n" + Describe(report, text));

    private (Report Report, Materials Materials, IEnumerable<string> Missing) Ready(string text, string folder)
    {
        var report = Reader.Shared.Read(text);
        if (report.Events == 0) throw NoMusic(report, text);
        if (report.Seconds > Longest) throw new SongError($"This song is {(long)report.Seconds} seconds long. Here, songs of up to 15 minutes can be rendered; the app itself can save longer ones.");
        var (materials, missing) = shelf.Open(report, folder, [Places.Songs]);
        return (report, materials, missing.Values.Order(StringComparer.Ordinal));
    }

    private static string Edited(string text, Given given)
    {
        if (given.Say("text") is { } whole) return given["edits"] is null ? whole : throw new SongError("Give edits or text, not both.");
        if (given["edits"] is not { ValueKind: JsonValueKind.Array } edits || edits.GetArrayLength() == 0) throw new SongError("Give edits or text.");
        foreach (var (i, edit) in edits.EnumerateArray().Index())
        {
            string? Word(string key) => edit.ValueKind == JsonValueKind.Object && edit.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? SongFile.Plain(v.GetString()!) : null;
            if (Word("old") is not { Length: > 0 } old || Word("new") is not { } made) throw new SongError($"Edit {i + 1} needs an old and a new text.");
            var hits = text.AsSpan().Count(old);
            if (hits != 1) throw new SongError($"Nothing was changed: the old text of edit {i + 1} is in the song {hits} times, and it must be there once.");
            text = text.Replace(old, made, StringComparison.Ordinal);
        }
        return text;
    }

    private string RenderSong(Given given, CancellationToken cancel)
    {
        var file = Find(given.Need("path"));
        var text = ReadText(file);
        var (report, materials, missing) = Ready(text, Path.GetDirectoryName(file)!);
        var format = given.Say("format") ?? "m4a";
        if (!kinds.TryGetValue(format, out var kind)) throw new SongError("The format is m4a, wav, loop, tracks, mid or musicxml.");
        var place = PlaceOf(given.Say("part"), report);
        var notes = kind is ExportKind.Mid or ExportKind.MusicXml;
        if (notes && place is not null) throw new SongError("MIDI and MusicXML files are made of the whole song, so leave part out.");
        var title = SafePath.Clean(Path.GetFileNameWithoutExtension(file) + (place is { } p ? " - " + NameAt(report, p) : "") + (kind == ExportKind.Loop ? " loop" : ""));
        var saved = new Exporter(files).Save(text, materials, kind, Path.Combine(Places.Songs, "Renders", title + kind switch { ExportKind.Tracks => "", ExportKind.Loop => ".wav", _ => "." + format }), place: place, cancel: cancel);
        if (notes) return $"Saved {saved}{(report.SampleAt.Count == 0 ? "" : "\nRecordings and sound files are not in it, only notes.")}";
        return string.Join('\n', [$"Saved {saved}", .. missing]);
    }

    private string ImportMidi(Given given)
    {
        var whole = Path.Combine(Places.Songs, SafePath.Expand(given.Need("path")));
        var file = SafePath.MayBeInside(whole, Places.Songs) ? SafePath.Real(whole) : whole;
        if (!SafePath.IsInside(whole, Places.Songs))
            throw new SongError($"{Path.GetFileName(file)} is outside the songs folder ({Places.Songs}). Ask the user to put it there, or to open it with File, Import MIDI File in the app.");
        byte[] data;
        try { data = File.ReadAllBytes(file); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new SongError($"There is no file at {file}.", e); }
        var name = given.Say("name") ?? Path.GetFileNameWithoutExtension(file);
        var (text, said) = Exchange.Song(data, name);
        return string.Join('\n', [$"Created {Create(name, text)}", .. said, Describe(text), "Read it with read_song: it holds the notes as they were in the file, and usually needs better sounds and a mix."]);
    }

    // files

    private List<string> OpenFiles()
    {
        try { return [.. (app.Ask(new(LinkAction.Status))?.Open ?? []).Select(SafePath.Real)]; }
        catch (SongError) { return []; }
    }
    private bool IsOpen(string file) => OpenFiles().Contains(file, SafePath.Same);

    /// <summary>Only .song files in the songs folder, or open in the app.</summary>
    private string Find(string path)
    {
        var whole = Path.Combine(Places.Songs, SafePath.Expand(path));
        if (!Path.GetExtension(whole).Equals(".song", StringComparison.OrdinalIgnoreCase)) whole += ".song";
        // the path as it was given is looked at too, because Windows leaves parts of odd ones out
        var file = SafePath.MayBeInside(whole, Places.Songs) ? SafePath.Real(whole) : whole;
        if (!SafePath.IsInside(whole, Places.Songs) && !IsOpen(file))
            throw new SongError($"{path} is outside the songs folder ({Places.Songs}). Only songs in there can be reached, or songs the user has open in the Songsheet app.");
        return File.Exists(file) ? file : throw new SongError($"There is no song at {file}. Call list_songs.");
    }

    /// <summary>What is open in the app may be newer than the file.</summary>
    private string ReadText(string file) => (IsOpen(file) ? app.Ask(new(LinkAction.Read) { Path = file })?.Text : null) is { } text ? SongFile.Plain(text) : SongFile.Read(file).Text;

    private void WriteText(string file, string text)
    {
        if (IsOpen(file) && app.Ask(new(LinkAction.Write) { Path = file, Text = SongFile.Plain(text) }) is not null) return;
        var crlf = SongFile.Read(file).Crlf;
        SongFile.KeepVersion(file);
        SongFile.Write(file, text, crlf);
    }

    private static string Create(string name, string text)
    {
        var plain = SafePath.Clean(name);
        if (plain.EndsWith(".song", StringComparison.OrdinalIgnoreCase)) plain = plain[..^5];
        if (plain.Length == 0) throw new SongError("Give the song a name.");
        Directory.CreateDirectory(Places.Songs);
        var path = Path.Combine(Places.Songs, plain + ".song");
        if (Path.Exists(path)) throw new SongError($"There is a song called {Path.GetFileName(path)} already. Choose another name, or use edit_song.");
        SongFile.Create(path, text);
        return path;
    }

    private string ListSongs()
    {
        var folder = SafePath.Real(Places.Songs);
        var open = OpenFiles();
        string[] songs = Directory.Exists(folder) ? [.. new FileSystemEnumerable<string>(folder, (ref FileSystemEntry e) => e.ToFullPath(),
            new() { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.Hidden | FileAttributes.System })
        {
            // names that begin with a dot are hidden, also on Windows, which does not know that itself
            ShouldIncludePredicate = (ref FileSystemEntry e) => !e.IsDirectory && !e.FileName.StartsWith('.') && e.FileName.EndsWith(".song", StringComparison.OrdinalIgnoreCase),
            // links to folders may go round in a circle
            ShouldRecursePredicate = (ref FileSystemEntry e) => !e.FileName.StartsWith('.') && (!e.Attributes.HasFlag(FileAttributes.ReparsePoint) || e.ToFileSystemInfo().LinkTarget is null),
        }.Select(SafePath.Real).Distinct().Order(StringComparer.Ordinal)] : [];
        List<string> lines = [$"Songs folder: {Places.Songs}"];
        lines.AddRange(songs.Take(500).Select(s => $"- {(SafePath.IsInside(s, folder) ? Path.GetRelativePath(folder, s) : s)}{(open.Contains(s, SafePath.Same) ? " (open in the app)" : "")}"));
        if (songs.Length == 0) lines.Add("(no songs yet)");
        string[] others = [.. open.Except(songs, SafePath.Same)];
        if (others.Length > 0) lines.AddRange(["", "Also open in the app:", .. others.Select(o => "- " + o)]);
        lines.AddRange(["", "Starters, for read_song:", .. Starter.All.Select(s => $"- {s.Name}: {s.About}")]);
        return string.Join('\n', lines);
    }

    // words

    private static string Describe(string text) => Describe(Reader.Shared.Read(text), text);

    private static string Describe(Report report, string text, IReadOnlyDictionary<string, string>? missing = null)
    {
        List<string> wrong = [.. report.Problems.Select(p => text.LineAndColumn(p.Start) is var (line, column) ? $"- line {line}, column {column}: {p.Text}" : ""),
            .. (missing?.Values ?? []).Order(StringComparer.Ordinal).Select(m => "- " + m)];
        List<string> lines = wrong.Count == 0 ? ["No problems."] : [$"{wrong.Count} problems:", .. wrong];
        var seconds = (long)Math.Round(report.Seconds, MidpointRounding.AwayFromZero);
        lines.Add($"{report.Bars} bars, {seconds / 60}:{seconds % 60:00}, {report.Events} notes and hits.");
        if (report.Sections.Count > 1)
        {
            lines.Add("Parts: " + string.Join("; ", report.Sections.Select(s => $"{(s.Name.Length == 0 ? "(start)" : s.Name)} {s.Bars} bars at {(int)s.Tempo}")));
            lines.Add("Play order: " + string.Join(", ", report.Order.Select(i => report.Sections[i].Name)));
        }
        // a line that does not fit evenly is often a miscount
        foreach (var part in report.Sections)
            foreach (var track in part.Tracks.Select(report.TrackOf))
                if (track is { Bars: > 0 } && part.Bars % track.Bars != 0)
                    lines.Add($"Note: in {(part.Name.Length == 0 ? "the song" : part.Name)}, {track.Name} has {track.Bars} bars and the part has {part.Bars}, so its repeat is cut off.");
        return string.Join('\n', lines);
    }

    private static string Sounds()
    {
        var all = Reader.Shared.Catalog;
        static IEnumerable<string> Rows(IReadOnlyDictionary<string, string> list) => list.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => $"- {p.Key}: {p.Value}");
        static IEnumerable<string> Specs(IReadOnlyDictionary<string, Catalog.Spec> list) => list.OrderBy(p => p.Key, StringComparer.Ordinal)
            .Select(p => $"- {p.Key} {(p.Value.IsRate ? "(a length such as 1/8)" : $"{(int)p.Value.Low} to {(int)p.Value.High}")}: {p.Value.About}");
        string Drums(int kind) => string.Join(", ", all.Drums.Where(d => d.Value == kind).Select(d => d.Key).Order(StringComparer.Ordinal));
        return string.Join('\n',
        [
            $"Noctave {all.Version}", "", "Sounds:", .. Rows(all.Sounds), "", "Drums: " + Drums(1), "Effects that fill their step: " + Drums(2), "", "Drum kits:", .. Rows(all.Kits),
            "", "Words for a track:", .. Rows(all.Words), "", "Numbers for a track:", .. Specs(all.Knobs), "", "Numbers for master:", .. Specs(all.Master),
            "", "Chords, after a root such as C or F#: major, " + string.Join(", ", all.Chords.Where(c => c.Length > 0)),
            .. all.More.SelectMany(g => (string[])["", g.Name + ":", .. g.Sounds.Select(s => "- " + s)]),
        ]);
    }
}
