using NAudio.MediaFoundation;
using NAudio.Wave;

namespace Songsheet.Windows.Tests;

public class MediaFilesTests : Home
{
    private readonly MediaFiles files = Only.Windows(() => new MediaFiles());

    private string Made(string name, Action<IWaveProvider, string> encode)
    {
        Sounds.Wav(At("tone.wav"), 44100, Sounds.Tone(440, 44100, 2));
        using var tone = new WaveFileReader(At("tone.wav"));
        encode(tone, At(name));
        return At(name);
    }

    [Fact]
    public void AnM4aIsAsLongAsItsSong()
    {
        var exporter = new Exporter(files);
        var wav = files.Read(exporter.Save(Tiny, new(), ExportKind.Wav, At("a.wav")));
        var m4a = files.Read(exporter.Save(Tiny, new(), ExportKind.M4a, At("a.m4a")));
        Assert.InRange(m4a.Left.Length, wav.Left.Length - 4096, wav.Left.Length + 4096);
        Assert.Contains(m4a.Left, x => Math.Abs(x) > .05);
    }

    [Fact]
    public void TheM4aHasTheBestRateWindowsGives()
    {
        var made = new Exporter(files).Save(File.ReadAllText(Shipped.PathOf("Starters/05 Chrome Beach.song")), new(), ExportKind.M4a, At("a.m4a"));
        var best = MediaFoundationEncoder.GetEncodeBitrates(AudioSubtypes.MFAudioFormat_AAC, 44100, 2).Max();
        Assert.Equal(best, MediaFiles.BestRate);
        using var file = new MediaFoundationReader(made);
        Assert.InRange(new FileInfo(made).Length * 8 / file.TotalTime.TotalSeconds, best * .8, best * 1.1);
    }

    [Fact]
    public void Mp3AndM4aCanBeSamples()
    {
        foreach (var path in new[] { Made("a.mp3", (tone, to) => MediaFoundationEncoder.EncodeToMp3(tone, to, 192000)), Made("a.m4a", (tone, to) => MediaFoundationEncoder.EncodeToAac(tone, to, 192000)) })
        {
            Assert.Equal(44100, files.RateOf(path));
            Assert.InRange(Sounds.Hertz(files.Read(path).Left, 440), 439.5, 440.5);
        }
    }

    [Fact]
    public void AnAiffIsReadToo()
    {
        Sounds.Aiff(At("a.aif"), 22050, [.. Sounds.Tone(440, 22050, 1).Select(x => (short)(x * 32767))]);
        Assert.InRange(Sounds.Hertz(files.Read(At("a.aif")).Left, 440), 439.5, 440.5);
        Assert.Equal(22050, files.RateOf(At("a.aif")));
    }

    [Theory, InlineData("a.wav"), InlineData("a.mp3"), InlineData("a.m4a"), InlineData("a.aif")]
    public void ATextFileIsNotASound(string name)
    {
        File.WriteAllText(At(name), "la la la");
        Assert.Equal("this is not a sound file Windows can read.", Assert.Throws<SongError>(() => files.Read(At(name))).Message);
        Assert.Equal(44100, files.RateOf(At(name)));
    }
}

internal static class Only
{
    /// <summary>These tests are built on every system and run on Windows.</summary>
    public static T Windows<T>(Func<T> make)
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has this.");
        return make();
    }
}
