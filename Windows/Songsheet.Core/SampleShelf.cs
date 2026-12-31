using System.Text;

namespace Songsheet.Core;

/// <summary>Opens the files that a song names, and remembers the sounds.</summary>
public sealed class SampleShelf(ISoundFiles files)
{
    private readonly Lock gate = new();
    private readonly Dictionary<string, (DateTime Changed, Wave Wave)> kept = [];
    private readonly Dictionary<string, (DateTime Changed, SoundBank Bank)> banks = [];

    /// <summary>
    /// Relative names are looked up beside the song. With <paramref name="inside"/>, files are only read below these folders: for songs that come in over MCP.
    /// Missing says for each name what is wrong, in a sentence.
    /// </summary>
    public (Materials Materials, IReadOnlyDictionary<string, string> Missing) Open(Report report, string? beside, IReadOnlyList<string>? inside = null)
    {
        var all = new Materials();
        var missing = new Dictionary<string, string>();
        foreach (var (name, path) in report.Samples)
        {
            try
            {
                if (SoundBank.Split(path) is var (file, choice)) all.Banks[name] = ReadBank(Find(file, beside, inside), file, choice, inside);
                else all.Waves[name] = ReadWave(Find(path, beside, inside), path);
            }
            catch (SongError e) { missing[name] = $"The sound file for \"{name}\" could not be opened: {e.Message}"; }
        }
        foreach (var (name, path) in report.Files)
        {
            try { all.Scales[path] = ReadScale(Find(path, beside, inside), path); }
            catch (SongError e) { missing["scale " + name] = $"The file for the scale \"{name}\" could not be opened: {e.Message}"; }
        }
        return (all, missing);
    }

    private static string Find(string path, string? beside, IReadOnlyList<string>? inside)
    {
        var expanded = SafePath.Expand(path);
        if (!Path.IsPathFullyQualified(expanded) && beside is null) throw new SongError("save the song first, or write the whole path, such as ~/Music/loop.wav.");
        var whole = Path.IsPathFullyQualified(expanded) ? expanded : Path.Combine(beside!, expanded);
        if (inside is not null && !inside.Any(folder => SafePath.MayBeInside(whole, folder))) throw new SongError($"{path} is outside the songs folder.");
        var real = SafePath.Real(whole);
        if (!Allowed(real, inside)) throw new SongError($"{path} is outside the songs folder.");
        return real;
    }

    private static bool Allowed(string file, IReadOnlyList<string>? inside) => inside is null || inside.Any(folder => SafePath.IsInside(file, folder));

    private static DateTime Changed(string file, string path) => File.Exists(file) ? File.GetLastWriteTimeUtc(file) : throw new SongError($"there is no file at {path}.");

    private Wave ReadWave(string file, string path)
    {
        var changed = Changed(file, path);
        lock (gate)
        {
            if (kept.TryGetValue(file, out var hit) && hit.Changed == changed) return hit.Wave;
            var wave = files.Read(file);
            kept[file] = (changed, wave);
            return wave;
        }
    }

    private SoundBank ReadBank(string file, string path, string choice, IReadOnlyList<string>? inside)
    {
        var changed = Changed(file, path);
        // an SFZ that was opened without a border says nothing about one with a border
        var key = $"{file}\n{choice}\n{string.Join('\n', inside ?? [])}";
        lock (gate)
        {
            if (banks.TryGetValue(key, out var hit) && hit.Changed == changed) return hit.Bank;
            var bank = SoundBank.Read(file, choice, files, other => Allowed(other, inside));
            if (banks.Count > 7) banks.Clear();
            banks[key] = (changed, bank);
            return bank;
        }
    }

    private static string ReadScale(string file, string path)
    {
        try
        {
            if (!File.Exists(file) || new FileInfo(file).Length >= 1_000_000) throw new SongError($"there is no file at {path}.");
            var text = File.ReadAllText(file, Encoding.UTF8);
            return Reader.Shared.IsScala(text) ? text : throw new SongError("this is not a Scala file that can be read.");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new SongError($"there is no file at {path}.", e); }
    }
}
