using System.Globalization;
using System.Text;

namespace Songsheet.Core;

/// <summary>Loop is a wav file of one round, of the song or of one part, that goes round and round without a seam.</summary>
public enum ExportKind { M4a, Wav, Loop, Tracks, Mid, MusicXml }

/// <summary>Saves songs as sound files, or as files with notes.</summary>
public sealed class Exporter(ISoundFiles files)
{
    /// <summary>
    /// Makes the files beside the target and moves them there when they are complete, so a half-made file is never left behind.
    /// The target is a file, or a folder for tracks. Without <paramref name="replacing"/>, and beside a folder that holds other things than tracks, a free name is chosen. Gives where it was saved.
    /// </summary>
    public string Save(string text, Materials materials, ExportKind kind, string target, bool replacing = false, int? place = null,
        Action<double>? progress = null, CancellationToken cancel = default)
    {
        var report = Reader.Shared.Read(text);
        if (report.Events == 0) throw new SongError("There is no music in this song yet.");
        target = Path.GetFullPath(target);
        var folder = Path.GetDirectoryName(target) ?? throw new SongError("The file could not be made.");
        var room = Path.Combine(folder, $".songsheet-{Guid.NewGuid():N}");
        try
        {
            Directory.CreateDirectory(folder);
            CheckRoom(report, kind, folder);
            new DirectoryInfo(room).Create();
            File.SetAttributes(room, File.GetAttributes(room) | FileAttributes.Hidden);
            var made = Path.Combine(room, "song");
            if (kind is ExportKind.Mid or ExportKind.MusicXml)
            {
                File.WriteAllBytes(made, kind == ExportKind.Mid ? Exchange.Midi(text, materials) : Exchange.Sheet(text, materials, Path.GetFileNameWithoutExtension(target)));
                progress?.Invoke(1);
            }
            else
            {
                using var render = new Render(text, materials, place, stems: kind == ExportKind.Tracks, looped: kind == ExportKind.Loop);
                var bars = Bars(render, progress, cancel);
                switch (kind)
                {
                    case ExportKind.M4a:
                        made += ".m4a";
                        files.SaveM4a(made, bars.Select(b => (b.Left, b.Right)));
                        break;
                    case ExportKind.Tracks: SaveTracks(made, report, bars); break;
                    default: SaveWav(made, bars, looped: kind == ExportKind.Loop); break;
                }
            }
            return Move(made, target, replacing, room);
        }
        catch (IOException e) when (FileWork.IsFull(e)) { throw new SongError(FileWork.Full, e); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new SongError("The file could not be made: " + e.Message, e); }
        finally { CleanUp(room); }
    }

    /// <summary>What is left must not make a finished save look failed: an old folder can hold links that Windows does not let go of.</summary>
    private static void CleanUp(string room)
    {
        try { if (Directory.Exists(room)) Directory.Delete(room, true); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    private static IEnumerable<RenderBar> Bars(Render render, Action<double>? progress, CancellationToken cancel)
    {
        for (var done = 1; render.Next() is { } bar; done++)
        {
            cancel.ThrowIfCancellationRequested();
            yield return bar;
            progress?.Invoke(Math.Min(1, (double)done / render.Bars));
        }
    }

    private static void CheckRoom(Report report, ExportKind kind, string folder)
    {
        var one = (report.Seconds + 10) * Render.Rate * 4;
        var need = kind switch
        {
            ExportKind.M4a => (report.Seconds + 10) * 40000,
            ExportKind.Wav or ExportKind.Loop => one,
            ExportKind.Tracks => one * (1 + report.Sections.SelectMany(s => s.Tracks).Distinct().Count()),
            _ => 1e7,
        };
        long left;
        try { left = new DriveInfo(folder).AvailableFreeSpace; }
        catch (Exception e) when (e is ArgumentException or IOException or UnauthorizedAccessException) { return; } // a folder on another computer does not say
        if (left < need) throw new SongError(FileWork.Full);
    }

    private static void SaveWav(string path, IEnumerable<RenderBar> bars, bool looped)
    {
        using var writer = new WavWriter(path);
        foreach (var bar in bars) writer.Add(bar.Left, bar.Right);
        writer.Finish(looped);
    }

    private static void SaveTracks(string folder, Report report, IEnumerable<RenderBar> bars)
    {
        Directory.CreateDirectory(folder);
        Dictionary<string, WavWriter> tracks = [];
        HashSet<string> used = new(StringComparer.OrdinalIgnoreCase) { "everything" };
        using var everything = new WavWriter(Path.Combine(folder, "everything.wav"));
        try
        {
            foreach (var bar in bars)
            {
                foreach (var (key, left, right) in bar.Stems)
                {
                    if (!tracks.TryGetValue(key, out var track))
                    {
                        string stem = StemName(key, report), name = stem;
                        for (var n = 2; !used.Add(name); n++) name = $"{stem} ({n})";
                        tracks[key] = track = new(Path.Combine(folder, name + ".wav"));
                    }
                    track.Silence(everything.Frames);
                    track.Add(left, right);
                }
                everything.Add(bar.Left, bar.Right);
            }
            foreach (var track in tracks.Values)
            {
                track.Silence(everything.Frames);
                track.Finish();
            }
            everything.Finish();
        }
        finally { foreach (var track in tracks.Values) track.Dispose(); }
    }

    /// <summary>"0/drumskick/1" is the first kick track of the first part.</summary>
    internal static string StemName(string key, Report report)
    {
        var bits = key.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (bits.Length != 3 || !int.TryParse(bits[0], NumberStyles.None, CultureInfo.InvariantCulture, out var section) || section >= report.Sections.Count) return key.Replace('/', ' ');
        var part = string.Concat(report.Sections[section].Name.EnumerateRunes().Where(r => Rune.IsLetter(r) || Rune.IsNumber(r) || r.Value is ' ' or '_' or '-')).Trim();
        var sound = bits[1].StartsWith("drums", StringComparison.Ordinal) && bits[1] != "drums" ? bits[1][5..] : bits[1];
        return $"{(part.Length == 0 ? "song" : part)} - {sound}{(bits[2] == "1" ? "" : " " + bits[2])}";
    }

    /// <summary>A folder with anything else in it is not ours to replace: somebody may have chosen their whole Music folder.</summary>
    private static bool HoldsOnlyTracks(string folder) => Directory.EnumerateFileSystemEntries(folder).All(e =>
        !Directory.Exists(e) && (Path.GetExtension(e).Equals(".wav", StringComparison.OrdinalIgnoreCase) || Path.GetFileName(e).ToLowerInvariant() is "desktop.ini" or "thumbs.db" or ".ds_store"));

    private static string Move(string made, string target, bool replacing, string room)
    {
        var tracks = Directory.Exists(made);
        if (replacing && !tracks)
        {
            FileWork.Replace(made, target);
            return target;
        }
        if (replacing && Directory.Exists(target) && HoldsOnlyTracks(target))
        {
            // beside the room and not in it, because the room is always deleted
            var old = room + "-old";
            FileWork.ReplaceFolder(made, target, old);
            CleanUp(old);
            return target;
        }
        var free = target;
        for (var n = 2; Path.Exists(free); n++)
            free = Path.Combine(Path.GetDirectoryName(target)!, $"{Path.GetFileNameWithoutExtension(target)} {n}{Path.GetExtension(target)}");
        if (tracks) FileWork.MoveFolder(made, free); else File.Move(made, free);
        return free;
    }
}
