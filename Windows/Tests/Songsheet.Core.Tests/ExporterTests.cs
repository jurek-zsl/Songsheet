using System.Xml.Linq;
using NAudio.Wave;

namespace Songsheet.Core.Tests;

public class ExporterTests : Home
{
    private readonly Exporter exporter = new(new PlainFiles());

    private string[] There => [.. Directory.GetFileSystemEntries(Folder).Select(f => Path.GetFileName(f)).Order(StringComparer.Ordinal)];

    [Fact]
    public void WavIsCompleteAndNeverReplacesAFile()
    {
        var first = exporter.Save(Tiny, new(), ExportKind.Wav, At("a.wav"));
        Assert.Equal(At("a.wav"), first);
        using (var file = new WaveFileReader(first))
        {
            Assert.Equal((44100, 2, 16), (file.WaveFormat.SampleRate, file.WaveFormat.Channels, file.WaveFormat.BitsPerSample));
            Assert.True(file.SampleCount > 2 * 44100);
            Assert.Equal(file.Length + 44, new FileInfo(first).Length);
        }
        var second = exporter.Save(Tiny, new(), ExportKind.Wav, At("a.wav"));
        Assert.Equal(At("a 2.wav"), second);
        Assert.Equal(File.ReadAllBytes(first), File.ReadAllBytes(second));
        File.WriteAllText(first, "old");
        Assert.Equal(first, exporter.Save(Tiny, new(), ExportKind.Wav, At("a.wav"), replacing: true));
        Assert.Equal(File.ReadAllBytes(second), File.ReadAllBytes(first));
        Assert.Equal(["a 2.wav", "a.wav"], There);
    }

    [Fact]
    public void NumbersAreRoundedAsTheEngineDoes()
    {
        using (var writer = new WavWriter(At("a.wav")))
        {
            writer.Add([0f, 1f, 2f, 0.5f], [-1f, -2f, 0.00001f, -0.5f]);
            writer.Silence(6);
            writer.Finish();
        }
        var data = File.ReadAllBytes(At("a.wav"));
        Assert.Equal(44 + 6 * 4, data.Length);
        Assert.Equal([0, -32767, 32767, -32767, 32767, 0, 16384, -16383, 0, 0, 0, 0], Enumerable.Range(0, 12).Select(i => (int)BitConverter.ToInt16(data, 44 + 2 * i)));
    }

    [Fact]
    public void EachTrackHasItsFile()
    {
        var made = exporter.Save(Tiny, new(), ExportKind.Tracks, At("Tracks"));
        Assert.Equal(At("Tracks"), made);
        var files = Directory.GetFiles(made).Order(StringComparer.Ordinal).ToArray();
        Assert.Equal(["a - piano.wav", "b - bass.wav", "b - kick.wav", "everything.wav"], files.Select(f => Path.GetFileName(f)));
        Assert.Single(files.Select(f => new FileInfo(f).Length).Distinct()); // all are as long as the song
        Assert.Equal(At("Tracks 2"), exporter.Save(Tiny, new(), ExportKind.Tracks, At("Tracks")));
        File.WriteAllText(At("Tracks", "old.wav"), "old");
        Assert.Equal(made, exporter.Save(Tiny, new(), ExportKind.Tracks, At("Tracks"), replacing: true));
        Assert.Equal(4, Directory.GetFiles(made).Length);
        Assert.Equal(["Tracks", "Tracks 2"], There);
    }

    [Fact]
    public void TrackNamesAreFileNames()
    {
        var report = Reader.Shared.Read("[Zażółć 2]\npiano: C4\n[b]\npiano: C4");
        Assert.Equal("Zażółć 2 - piano", Exporter.StemName("0/piano/1", report));
        Assert.Equal("b - kick 3", Exporter.StemName("1/drumskick/3", report));
        Assert.Equal("9 piano 1", Exporter.StemName("9/piano/1", report));
        var odd = report with { Sections = [report.Sections[0] with { Name = "a:b/c? 🎹" }] };
        Assert.Equal("abc - piano", Exporter.StemName("0/piano/1", odd));
        Assert.Equal("song - piano", Exporter.StemName("0/piano/1", report with { Sections = [report.Sections[0] with { Name = "?" }] }));
    }

    [Fact]
    public void CancellingLeavesNothing()
    {
        using var stop = new CancellationTokenSource();
        Assert.ThrowsAny<OperationCanceledException>(() => exporter.Save(Tiny, new(), ExportKind.Wav, At("a.wav"), progress: _ => stop.Cancel(), cancel: stop.Token));
        Assert.Empty(There);
    }

    [Fact]
    public void ProgressGoesToTheEnd()
    {
        List<double> all = [];
        exporter.Save(Tiny, new(), ExportKind.Wav, At("a.wav"), progress: all.Add);
        Assert.Equal(all.Order(), all);
        Assert.Equal(1, all[^1]);
    }

    [Fact]
    public void OnePartCanBeSaved()
    {
        var whole = exporter.Save(Tiny, new(), ExportKind.Wav, At("whole.wav"));
        var part = exporter.Save(Tiny, new(), ExportKind.Wav, At("part.wav"), place: 1);
        Assert.True(new FileInfo(part).Length < new FileInfo(whole).Length);
    }

    [Fact]
    public void ALoopIsOnePartWithItsLoopPoints()
    {
        var data = File.ReadAllBytes(exporter.Save(Tiny, new(), ExportKind.Loop, At("a.wav"), place: 1));
        const int sound = 44100 * 4;
        Assert.Equal(44 + sound + 68, data.Length);
        Assert.Equal(data.Length - 8, BitConverter.ToInt32(data, 4));
        Assert.Equal(sound, BitConverter.ToInt32(data, 40));
        var points = data.AsSpan(44 + sound);
        Assert.True(points.StartsWith("smpl"u8));
        // the size, then nine numbers of which the last but one is how many loops there are, then the loop: the last sample is the last that is played
        Assert.Equal([60, 0, 0, 22676, 60, 0, 0, 0, 1, 0, 0, 0, 0, 44099, 0, 0], Enumerable.Range(0, 16).Select(i => BitConverter.ToInt32(data, 48 + sound + 4 * i)));
        Assert.Equal(44 + 88200 * 4 + 68, new FileInfo(exporter.Save(Tiny, new(), ExportKind.Loop, At("b.wav"))).Length);
        Assert.Equal(["a.wav", "b.wav"], There);
    }

    [Fact]
    public void ASongWithoutMusicIsNotSaved()
    {
        Assert.Equal("There is no music in this song yet.", Assert.Throws<SongError>(() => exporter.Save("// nothing", new(), ExportKind.Wav, At("a.wav"))).Message);
        Assert.Throws<SongError>(() => exporter.Save(Tiny, new(), ExportKind.M4a, At("a.m4a"))); // only the Windows part can do this
        Assert.Empty(There);
    }

    [Fact]
    public void AFileHeldOpenIsLeftAlone()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows holds files.");
        File.WriteAllText(At("a.wav"), "old");
        using (File.Open(At("a.wav"), FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            var e = Assert.Throws<SongError>(() => exporter.Save(Tiny, new(), ExportKind.Wav, At("a.wav"), replacing: true));
            Assert.Equal("a.wav is open in another program. Close it there, or choose another name.", e.Message);
        }
        Assert.Equal("old", File.ReadAllText(At("a.wav")));
        Assert.Equal(["a.wav"], There);
    }

    [Fact]
    public void AFolderWithALinkInItIsNotReplaced()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has these links.");
        Directory.CreateDirectory(At("Tracks"));
        Directory.CreateDirectory(At("Mine"));
        File.WriteAllText(At("Mine", "keep.txt"), "mine");
        Junction(At("Tracks", "junction"), At("Mine"));
        Assert.Equal(At("Tracks 2"), exporter.Save(Tiny, new(), ExportKind.Tracks, At("Tracks"), replacing: true));
        Assert.Equal(4, Directory.GetFileSystemEntries(At("Tracks 2")).Length);
        Assert.Equal("mine", File.ReadAllText(At("Mine", "keep.txt")));
        foreach (var left in Directory.GetDirectories(Folder, "junction", SearchOption.AllDirectories)) Directory.Delete(left);
    }

    [Fact]
    public void NotesInAndOut()
    {
        const string song = "tempo 100\n[a]\npiano: C4 D4 E4 F4\nkick: x...x...x...x...\n";
        exporter.Save(song, new(), ExportKind.Mid, At("a.mid"));
        exporter.Save(song, new(), ExportKind.MusicXml, At("a.musicxml"));
        var (text, said) = Exchange.Song(File.ReadAllBytes(At("a.mid")), "a");
        Assert.Empty(said);
        Assert.Contains("[a]\npiano: C4 D4 E4 F4\nkick: x...x...x...x...", text);
        Assert.Equal(2, XDocument.Parse(File.ReadAllText(At("a.musicxml"))).Root!.Elements("part").Count());
        Assert.Equal("This is not a MIDI file that can be read.", Assert.Throws<SongError>(() => Exchange.Song([1, 2, 3], "a")).Message);
        Assert.Equal("This MIDI file is too large.", Assert.Throws<SongError>(() => Exchange.Song(new byte[20_000_000], "a")).Message);
    }

    [Theory]
    [InlineData("thesis.docx")]
    [InlineData("Holiday/photo.jpg")]
    public void AFolderWithOtherThingsInItIsNeverReplaced(string other)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(At("Music", other))!);
        File.WriteAllText(At("Music", other), "mine");
        Assert.Equal(At("Music 2"), exporter.Save(Tiny, new(), ExportKind.Tracks, At("Music"), replacing: true));
        Assert.Equal("mine", File.ReadAllText(At("Music", other)));
        Assert.Equal(["Music", "Music 2"], There);
    }

    [Fact]
    public void AnEmptyFolderIsUsed()
    {
        Directory.CreateDirectory(At("Tracks"));
        Assert.Equal(At("Tracks"), exporter.Save(Tiny, new(), ExportKind.Tracks, At("Tracks"), replacing: true));
        Assert.Equal(["Tracks"], There);
    }
}
