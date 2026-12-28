using System.Text.Json;

namespace Songsheet.Core.Tests;

public class MeasureTests
{
    private const string Tiny = "tempo 240\nplay: a, b\n[a]\npiano: C4 E4 G4 .\n[b]\nbass: C2 - G2 .\nkick: x x x x";

    /// <summary>A tone of 1000 hertz, 20 decibels below full, is -20 LUFS. The standard says so.</summary>
    [Fact]
    public void LoudnessOfATone()
    {
        var meter = new LoudnessMeter();
        var tone = Sounds.Tone(997, 44100, 3, 0.1);
        meter.Add(tone, tone);
        Assert.Equal(-20, meter.Loudness()!.Value, 0.1);
        Assert.Null(new LoudnessMeter().Loudness());
    }

    [Theory]
    [InlineData(40, "below_60")]
    [InlineData(1000, "250_to_2000")]
    [InlineData(12000, "above_8000")]
    public void ATonesBalance(double hertz, string band)
    {
        var tone = Sounds.Tone(hertz, 44100, 1);
        var both = new Balance();
        both.Add(tone, tone);
        Assert.True(both.Shares[band] > 99, $"{both.Shares[band]}");
        Assert.Equal(0, both.Width);
        var opposite = new Balance();
        opposite.Add(tone, [.. tone.Select(x => x / 2)]);
        Assert.Equal(0.33, opposite.Width);
    }

    [Fact]
    public void ThePeakBetweenTwoSamplesCounts()
    {
        // a quarter of the rate, an eighth of a turn late: every sample is at 0.707, the top is between them
        float[] tone = [.. Enumerable.Range(0, 4410).Select(i => (float)Math.Sin(Math.PI / 2 * i + Math.PI / 4))];
        Assert.Equal(0.7071, tone.Max(), 0.001);
        Assert.Equal(1, TruePeak.Of(tone[1000..2000]), 0.01);
    }

    [Fact]
    public void Measuring()
    {
        var whole = Measurements.Measure(Tiny, new());
        var quiet = Measurements.Measure("volume 40\n" + Tiny, new());
        Assert.Equal(["a", "b"], whole.Parts.Select(p => p.Name));
        Assert.Equal(["bass", "kick", "piano"], whole.Tracks.Select(t => t.Track).Order());
        Assert.True(quiet.LoudnessLufs < whole.LoudnessLufs - 4);
        Assert.Equal(100, whole.BalancePercent.Values.Sum(), 0.5);
        Assert.Equal("b", Assert.Single(Measurements.Measure(Tiny, new(), place: 1).Parts).Name);
    }

    [Fact]
    public void MeasuringCanBeStopped() =>
        Assert.ThrowsAny<OperationCanceledException>(() => Measurements.Measure(Tiny, new(), cancel: new CancellationToken(true)));

    [Fact]
    public void TheJsonHasTheSameNamesAsOnTheMac()
    {
        var json = Measurements.Measure(Tiny, new()).ToJson(false);
        foreach (var key in new[] { "seconds", "loudness_lufs", "true_peak_db", "clipped_samples", "balance_percent", "start_seconds", "sounding_percent" })
            Assert.Contains($"\"{key}\":", json);
        Assert.DoesNotContain("null", new Measurements { TruePeakDb = 0, BalancePercent = new Dictionary<string, double>(), Parts = [], Tracks = [] }.ToJson(false));
    }

    /// <summary>What the Mac app says about five songs is in the folder measured.</summary>
    [Fact]
    public void FiveSongsMeasureAsOnTheMac() => Parallel.ForEach(Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "measured")), file =>
    {
        var name = Path.GetFileNameWithoutExtension(file);
        using var mac = JsonDocument.Parse(File.ReadAllText(file));
        using var here = JsonDocument.Parse(Measurements.Measure(File.ReadAllText(Directory.GetFiles(Shipped.PathOf("Starters"), $"?? {name}.song").Single()), new()).ToJson(false));
        Same(mac.RootElement, here.RootElement, name);
    });

    private static void Same(JsonElement mac, JsonElement here, string at)
    {
        Assert.True(mac.ValueKind == here.ValueKind, at);
        switch (mac.ValueKind)
        {
            case JsonValueKind.Object:
                Assert.Equal(mac.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal), here.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal));
                foreach (var p in mac.EnumerateObject()) Same(p.Value, here.GetProperty(p.Name), $"{at}.{p.Name}");
                break;
            case JsonValueKind.Array:
                Assert.True(mac.GetArrayLength() == here.GetArrayLength(), at);
                foreach (var (i, item) in mac.EnumerateArray().Index()) Same(item, here[i], $"{at}[{i}]");
                break;
            case JsonValueKind.Number:
                var (a, b) = (mac.GetDouble(), here.GetDouble());
                Assert.True(Math.Abs(a - b) < (at.EndsWith("width") ? 0.011 : 0.101), $"{at}: {a} on the Mac, {b} here");
                break;
            default: Assert.Equal(mac.ToString(), here.ToString()); break;
        }
    }
}
