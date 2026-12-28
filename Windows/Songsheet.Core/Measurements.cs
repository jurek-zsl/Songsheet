using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Songsheet.Core;

/// <summary>Numbers about how a song sounds, for somebody who cannot hear it.</summary>
public sealed record Measurements
{
    public sealed record Part
    {
        public required int Place { get; init; }
        public required string Name { get; init; }
        public required double StartSeconds { get; init; }
        public required double Seconds { get; init; }
        public double? LoudnessLufs { get; init; }
        public required double PeakDb { get; init; }
        public required IReadOnlyDictionary<string, double> BalancePercent { get; init; }
        public required double Width { get; init; }
    }

    /// <summary>LevelDb is how loud a track is while it sounds.</summary>
    public sealed record TrackLevel(string Part, string Track, double LevelDb, double PeakDb, double SoundingPercent);

    public double Seconds { get; init; }
    public double? LoudnessLufs { get; init; }
    public required double TruePeakDb { get; init; }
    public int ClippedSamples { get; init; }
    public required IReadOnlyDictionary<string, double> BalancePercent { get; init; }
    public double Width { get; init; }
    public required IReadOnlyList<Part> Parts { get; init; }
    public required IReadOnlyList<TrackLevel> Tracks { get; init; }

    private static readonly JsonSerializerOptions compact = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, // names of parts stay readable
    };
    private static readonly JsonSerializerOptions indented = new(compact) { WriteIndented = true, NewLine = "\n" };

    public string ToJson(bool indented) => JsonSerializer.Serialize(this, indented ? Measurements.indented : compact);

    /// <summary>Halves go away from zero, and there is no "-0".</summary>
    internal static double Rounded(double x, int digits = 1)
    {
        var p = Math.Pow(10, digits);
        return Math.Round(x * p, MidpointRounding.AwayFromZero) / p + 0.0;
    }
    private static double Decibels(double x) => Rounded(20 * Math.Log10(Math.Max(x, 1e-6)));

    private sealed class Stretch(int place, long from)
    {
        public readonly int Place = place;
        public readonly long From = from;
        public readonly Balance Balance = new();
        public long To = from;
        public double Top;
    }
    private sealed class Level { public double Energy, Top; public long Count, All; }

    /// <summary>Renders the song, or one place of it, and measures it.</summary>
    public static Measurements Measure(string text, Materials materials, int? place = null, CancellationToken cancel = default)
    {
        var report = Reader.Shared.Read(text);
        if (report.Events == 0) throw new SongError("There is no music in this song yet.");
        using var render = new Render(text, materials, place, stems: true);
        var meter = new LoudnessMeter();
        var whole = new Balance();
        double top = 0;
        long frames = 0;
        var clipped = 0;
        List<Stretch> parts = [];
        OrderedDictionary<string, Level> tracks = [];
        float[][] tails = [new float[12], new float[12]];
        while (render.Next() is { } bar)
        {
            cancel.ThrowIfCancellationRequested();
            meter.Add(bar.Left, bar.Right);
            whole.Add(bar.Left, bar.Right);
            if (bar.Place >= 0 && (parts.Count == 0 || parts[^1].Place != bar.Place)) parts.Add(new(bar.Place, frames));
            double peak = 0;
            foreach (var (side, sound) in new[] { bar.Left, bar.Right }.Index())
            {
                float[] joined = [.. tails[side], .. sound];
                peak = Math.Max(peak, TruePeak.Of(joined));
                tails[side] = joined[Math.Max(0, joined.Length - TruePeak.Reach)..];
                clipped += sound.Count(x => Math.Abs(x) >= 0.9999f);
            }
            top = Math.Max(top, peak);
            frames += bar.Left.Length;
            if (bar.Place >= 0)
            {
                parts[^1].To = frames;
                parts[^1].Top = Math.Max(parts[^1].Top, peak);
                parts[^1].Balance.Add(bar.Left, bar.Right);
            }
            foreach (var (name, left, right) in bar.Stems)
            {
                if (!tracks.TryGetValue(name, out var level)) tracks.Add(name, level = new());
                for (var i = 0; i < left.Length; i++)
                {
                    double l = left[i], r = right[i], m = Math.Max(Math.Abs(l), Math.Abs(r));
                    if (m > 0.002) { level.Energy += (l * l + r * r) / 2; level.Count++; }
                    if (m > level.Top) level.Top = m;
                }
                level.All += left.Length;
            }
        }
        double? Loudness(Stretch p) => meter.Loudness((int)(p.From / LoudnessMeter.Slice), (int)Math.Max(p.From / LoudnessMeter.Slice + 1, p.To / LoudnessMeter.Slice));
        return new()
        {
            Seconds = Rounded((double)frames / Render.Rate),
            LoudnessLufs = meter.Loudness() is { } all ? Rounded(all) : null,
            TruePeakDb = Decibels(top),
            ClippedSamples = clipped,
            BalancePercent = whole.Shares,
            Width = whole.Width,
            Parts = [.. parts.Select(p => new Part
            {
                Place = p.Place + 1,
                Name = report.Sections[report.Order[p.Place]].Name,
                StartSeconds = Rounded((double)p.From / Render.Rate),
                Seconds = Rounded((double)(p.To - p.From) / Render.Rate),
                LoudnessLufs = Loudness(p) is { } loud ? Rounded(loud) : null,
                PeakDb = Decibels(p.Top),
                BalancePercent = p.Balance.Shares,
                Width = p.Balance.Width,
            })],
            Tracks = [.. tracks.Where(t => t.Value.Count > 0).Select(t =>
            {
                var name = Exporter.StemName(t.Key, report).Split(" - ", 2);
                return new TrackLevel(name[0], name.Length > 1 ? name[1] : "", Decibels(Math.Sqrt(t.Value.Energy / t.Value.Count)), Decibels(t.Value.Top), Rounded(100.0 * t.Value.Count / t.Value.All));
            })],
        };
    }
}
