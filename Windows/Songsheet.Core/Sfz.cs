using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Songsheet.Core;

/// <summary>A .sfz file: a text that says which sound files make an instrument.</summary>
internal static partial class Sfz
{
    // a text made to be slow is given up, not waited for
    private const int Patience = 5000;
    private const string TooLarge = "this SFZ file is too large.";

    [GeneratedRegex(@"/\*[\s\S]*?\*/", RegexOptions.None, Patience)] private static partial Regex LongComment();
    [GeneratedRegex(@"//[^\r\n]*", RegexOptions.None, Patience)] private static partial Regex Comment();
    [GeneratedRegex(@"#define\s+(\$\w+)\s+(\S+)", RegexOptions.None, Patience)] private static partial Regex Define();
    [GeneratedRegex(@"^([a-g])([#b♯♭]?)(-?[0-9])\z")] private static partial Regex Named();
    /// <summary>&lt;name>, or word=value, where a value goes on until the next word= because file names can have spaces.</summary>
    [GeneratedRegex(@"<(\w+)>|([A-Za-z_]\w*)=(.*?)(?=\s+[A-Za-z_]\w*=|\s*<\w+>|\s*[\r\n]|\s*\z)", RegexOptions.None, Patience)] private static partial Regex Piece();

    internal static int? Whole(string word) => int.TryParse(word, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var n) ? n : null;

    private static int? Note(string? word)
    {
        if (word is null) return null;
        if (Whole(word) is { } number) return number is >= -1 and <= 127 ? number : null;
        if (Named().Match(word.ToLowerInvariant()) is not { Success: true } hit) return null;
        var step = hit.Groups[1].Value[0] switch { 'c' => 0, 'd' => 2, 'e' => 4, 'f' => 5, 'g' => 7, 'a' => 9, _ => 11 };
        var sign = hit.Groups[2].Value switch { "" => 0, "#" or "♯" => 1, _ => -1 };
        var note = (Whole(hit.Groups[3].Value)!.Value + 1) * 12 + step + sign;
        return note is >= 0 and <= 127 ? note : null;
    }

    /// <summary>The part of a wav file that is marked to go round. Other files count as having none.</summary>
    private static (long Start, long End) LoopIn(string path)
    {
        try
        {
            using var file = File.OpenRead(path);
            using var reader = new BinaryReader(file, Encoding.Latin1);
            string Word() => Encoding.Latin1.GetString(reader.ReadBytes(4));
            if (Word() != "RIFF" || reader.ReadBytes(4).Length < 4 || Word() != "WAVE") return default;
            (long, long) found = default;
            for (long at = 12; at + 8 <= file.Length;)
            {
                file.Position = at;
                var name = Word();
                long size = reader.ReadUInt32();
                if (name == "smpl" && at + 60 <= file.Length)
                {
                    file.Position = at + 36;
                    var loops = reader.ReadUInt32();
                    file.Position = at + 52;
                    if (loops > 0) found = (reader.ReadUInt32(), reader.ReadUInt32());
                }
                at += 8 + size + size % 2;
            }
            return found;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return default; }
    }

    public static SoundBank Read(string path, ISoundFiles files, Func<string, bool> allowed)
    {
        if (new FileInfo(path).Length >= 4_000_000) throw new SongError(TooLarge);
        try { return new Reading(path, files, allowed).Bank(File.ReadAllText(path, Encoding.UTF8)); }
        catch (RegexMatchTimeoutException e) { throw new SongError(TooLarge, e); }
    }

    private static string Plain(string text)
    {
        text = Comment().Replace(LongComment().Replace(text, " "), " ");
        // names that the file gives to pieces of text
        Dictionary<string, string> names = [];
        foreach (var hit in Define().Matches(text).Take(200)) names[hit.Groups[1].Value] = hit.Groups[2].Value;
        text = Define().Replace(text, " ");
        foreach (var (name, piece) in names.OrderByDescending(n => n.Key.Length))
        {
            var many = (long)text.AsSpan().Count(name);
            if (text.Length + many * (piece.Length - name.Length) >= 8_000_000) throw new SongError(TooLarge);
            text = text.Replace(name, piece, StringComparison.Ordinal);
        }
        return text;
    }

    private sealed class Reading(string path, ISoundFiles files, Func<string, bool> allowed)
    {
        private sealed record Sound(int Left, int Right, double Rate, long Start, long End);

        private readonly string folder = Path.GetDirectoryName(Path.GetFullPath(path))!;
        private readonly Dictionary<string, Dictionary<string, string>> levels = [];
        private readonly Dictionary<string, Sound> sounds = [];
        private readonly List<Zone> zones = [];
        private readonly List<float[]> recordings = [];
        private readonly Stopwatch clock = new(); // of the text alone, without the sound files
        private long total;

        public SoundBank Bank(string text)
        {
            var level = "";
            Dictionary<string, string> own = [];
            void Close()
            {
                if (level == "region") Region(own);
                else if (level.Length > 0)
                {
                    levels[level] = own;
                    if (level == "global") levels.Remove("master");
                    if (level is not ("group" or "control")) levels.Remove("group");
                }
                own = [];
            }
            clock.Start();
            foreach (Match hit in Piece().Matches(Plain(text)))
            {
                if (clock.ElapsedMilliseconds > Patience) throw new SongError(TooLarge); // the regex only looks at the time of one match
                if (hit.Groups[1].Success) { Close(); level = hit.Groups[1].Value; }
                else own[hit.Groups[2].Value] = hit.Groups[3].Value.Trim();
            }
            Close();
            return zones.Count > 0 ? new(zones, recordings, Path.GetFileNameWithoutExtension(path)) : throw new SongError("this SFZ file names no sounds that can be played.");
        }

        private Sound Open(string name)
        {
            if (sounds.TryGetValue(name, out var known)) return known;
            var whole = Path.Combine(folder, name);
            if (!allowed(whole)) throw new SongError($"{name} is outside the songs folder."); // first, because looking at a file on another computer signs in there
            var file = SafePath.Real(whole);
            if (!File.Exists(file)) throw new SongError($"it needs {name}, and there is no such file.");
            clock.Stop();
            var wave = files.Read(file);
            clock.Start();
            var one = wave.Left.AsSpan().SequenceEqual(wave.Right);
            total += (long)wave.Left.Length * (one ? 1 : 2);
            if (total > SoundBank.Most) throw new SongError(SoundBank.TooLarge);
            recordings.Add([.. wave.Left, 0]);
            if (!one) recordings.Add([.. wave.Right, 0]);
            var (start, end) = LoopIn(file);
            return sounds[name] = new(recordings.Count - (one ? 1 : 2), recordings.Count - 1, files.RateOf(file), start, end);
        }

        private void Region(Dictionary<string, string> own)
        {
            Dictionary<string, string>?[] near = [own, levels.GetValueOrDefault("group"), levels.GetValueOrDefault("master"), levels.GetValueOrDefault("global"), levels.GetValueOrDefault("control")];
            string? Text(string key)
            {
                foreach (var level in near) if (level?.GetValueOrDefault(key) is { } value) return value;
                return null;
            }
            double Number(string key, double usual) =>
                double.TryParse(Text(key), NumberStyles.Float, CultureInfo.InvariantCulture, out var n) && double.IsFinite(n) ? n : usual;
            double Within(string key, double usual, double low, double high) => Math.Clamp(Number(key, usual), low, high);

            if (Text("sample") is not { } sample || sample.StartsWith('*') || (Text("trigger") ?? "attack") is not ("attack" or "first")) return;
            // of recordings that take turns only the first is used
            if (Number("seq_position", 1) != 1 || Number("lorand", 0) != 0) return;
            var key = Note(Text("key")) is { } n and not -1 ? n : (int?)null;
            var zone = new Zone
            {
                Low = Math.Max(0, Note(Text("lokey")) ?? key ?? 0),
                High = Note(Text("hikey")) ?? key ?? 127,
                Root = Note(Text("pitch_keycenter")) ?? key ?? 60,
                Soft = (int)Within("lovel", 1, 1, 128),
                Loud = (int)Within("hivel", 127, 0, 127),
            };
            if (zone.High < 0 || zone.Low > zone.High || zone.Soft > zone.Loud) return;
            var sound = Open((Text("default_path") + sample).Replace('\\', '/'));
            (zone.Left, zone.Right) = (sound.Left, sound.Right);
            zone.Cents = Number("tune", Number("pitch", 0)) + 100 * Number("transpose", 0);
            zone.Track = Within("pitch_keytrack", 100, -1200, 1200);
            zone.Gain = Math.Pow(10, Within("volume", 0, -144, 12) / 20);
            zone.Pan = Within("pan", 0, -100, 100) / 100;
            zone.Hold = Within("ampeg_hold", 0, 0, 60);
            zone.Attack = Within("ampeg_attack", 0, 0, 60);
            zone.Decay = Within("ampeg_decay", 0, 0, 60);
            zone.Sustain = Within("ampeg_sustain", 100, 0, 100) / 100;
            zone.Release = Within("ampeg_release", 0.05, 0.01, 8);
            // files are turned into 44100 numbers a second, and places in them move along
            double by = 44100 / sound.Rate;
            double Place(string a, string b, double usual) => Math.Clamp(Number(a, Number(b, usual)), 0, 1e9) * by;
            var mode = Text("loop_mode") ?? Text("loopmode") ?? (sound.End > sound.Start ? "loop_continuous" : "no_loop");
            double start = Math.Round(Place("loop_start", "loopstart", sound.Start), MidpointRounding.AwayFromZero);
            double end = Math.Min(recordings[zone.Left].Length - 1, Math.Round(Place("loop_end", "loopend", sound.End) + by, MidpointRounding.AwayFromZero));
            if (mode is "loop_continuous" or "loop_sustain" && start + 2 < end) (zone.Loop, zone.Start, zone.End) = (mode == "loop_sustain" ? 2 : 1, (int)start, (int)end);
            zones.Add(zone);
            if (zones.Count > 4096) throw new SongError("this SFZ file has too many parts.");
        }
    }
}
