using System.Diagnostics;
using System.Text;

namespace Songsheet.Core.Tests;

public class SoundBankTests : Home
{
    private readonly PlainFiles files = new();

    private SoundBank Read(string path, string choice = "", Func<string, bool>? allowed = null) => SoundBank.Read(path, choice, files, allowed ?? (_ => true));
    private string Font()
    {
        File.WriteAllBytes(At("tone.sf2"), Fonts.Make());
        return At("tone.sf2");
    }

    [Theory]
    [InlineData("~/Sounds/piano.sf2 Grand Piano", "~/Sounds/piano.sf2", "Grand Piano")]
    [InlineData(@"C:\My Music\piano.sf2", @"C:\My Music\piano.sf2", "")]
    [InlineData("harp/harp.sfz", "harp/harp.sfz", "")]
    [InlineData("A.SF2 8:3 ", "A.SF2", "8:3")]
    public void PathAndChoice(string given, string path, string choice) => Assert.Equal((path, choice), SoundBank.Split(given));

    [Fact]
    public void OtherFilesAreNoBanks() => Assert.Null(SoundBank.Split("kick.wav"));

    [Fact]
    public void ASoundFontHasItsZones()
    {
        var bank = Read(Font());
        Assert.Equal("Tone", bank.Name);
        Assert.Equal(2, bank.Zones.Count);
        var (soft, hard) = (bank.Zones[0], bank.Zones[1]);
        Assert.Equal((1, 90, 91, 127), (soft.Soft, soft.Loud, hard.Soft, hard.Loud));
        Assert.Equal((0, 127, Fonts.Root, Fonts.Off), (soft.Low, soft.High, soft.Root, soft.Cents));
        Assert.Equal((1, 0, Fonts.Length), (soft.Loop, soft.Start, soft.End));
        Assert.Equal(0.25, soft.Release, 1e-9); // 2 to the power of -2400 / 1200
        Assert.Equal(1, soft.Sustain);
        Assert.NotEqual(soft.Left, hard.Left);
        Assert.Equal(soft.Left, soft.Right);
        Assert.Equal(Fonts.Length + 1, bank.Recordings[soft.Left].Length); // one more, so that the engine can look one ahead
        Assert.Equal(0, bank.Recordings[soft.Left][^1]);
        Assert.Equal(0.5, bank.Recordings[soft.Left].Max(), 0.001);
    }

    [Theory]
    [InlineData("tone", "Tone")]
    [InlineData("7", "Short One")]
    [InlineData("0:7", "Short One")]
    [InlineData("short", "Short One")]
    public void SoundsAreFoundByNameAndNumber(string choice, string name) => Assert.Equal(name, Read(Font(), choice).Name);

    [Fact]
    public void AnUnknownSoundIsNamed() =>
        Assert.Equal("there is no sound \"Trumpet\" in it. It has 2: 0 Tone, 7 Short One.", Assert.Throws<SongError>(() => Read(Font(), "Trumpet")).Message);

    [Fact]
    public void PackedFontsAreRefused()
    {
        File.WriteAllBytes(At("a.sf3"), Fonts.Make());
        Assert.Equal("SF3 files are packed SoundFonts, which cannot be read here. Save it as .sf2 first.", Assert.Throws<SongError>(() => Read(At("a.sf3"))).Message);
    }

    [Fact]
    public void DamagedFilesNeverCrash()
    {
        var good = Fonts.Make();
        var tables = good.AsSpan().IndexOf("pdta"u8);
        var random = new Random(5);
        var opened = 0;
        for (var i = 0; i < 500; i++)
        {
            var bad = good.ToArray();
            for (var k = 0; k <= random.Next(8); k++) bad[(i % 5 == 0 ? 0 : tables) + random.Next(bad.Length - (i % 5 == 0 ? 0 : tables))] = (byte)random.Next(256);
            if (i % 4 == 0) bad.AsSpan(tables + random.Next(good.Length - tables - 8), 4).Fill(255);
            File.WriteAllBytes(At("bad.sf2"), i % 7 == 0 ? bad[..random.Next(bad.Length)] : bad);
            var clock = Stopwatch.StartNew();
            try { Check(Read(At("bad.sf2"))); opened++; } catch (SongError) { }
            Assert.True(clock.Elapsed.TotalSeconds < 1, $"damage {i} took {clock.Elapsed}");
        }
        Assert.InRange(opened, 1, 499);
    }

    /// <summary>The engine trusts these places, so they have to be right whatever the file says.</summary>
    private static void Check(SoundBank bank) => Assert.All(bank.Zones, z =>
    {
        Assert.InRange(z.Left, 0, bank.Recordings.Count - 1);
        Assert.InRange(z.Right, 0, bank.Recordings.Count - 1);
        Assert.True(z.Start >= 0 && z.End >= z.Start && z.End < bank.Recordings[z.Left].Length);
        Assert.True(double.IsFinite(z.Gain + z.Cents + z.Track + z.Pan + z.Hold + z.Attack + z.Decay + z.Sustain + z.Release + z.Rate));
    });

    [Fact]
    public void AnSfzNamesItsFiles()
    {
        Directory.CreateDirectory(At("my sounds"));
        Sounds.Wav(At("my sounds", "low tone.wav"), 22050, Sounds.Tone(400, 22050, 0.1));
        Sounds.Wav(At("high.wav"), 44100, Sounds.Tone(800, 44100, 0.1), Sounds.Tone(500, 44100, 0.1));
        File.WriteAllText(At("tone.sfz"), """
            // a comment
            #define $R 67
            <global> ampeg_release=0.3 tune=-35
            <group> lovel=1 hivel=90
            <region> sample=my sounds\low tone.wav pitch_keycenter=$R loop_mode=loop_continuous loop_start=0 loop_end=2204
            /* two
               lines */
            <group> lovel=91 hivel=127
            <region> sample=high.wav lokey=c-1 hikey=g9 pitch_keycenter=a#4 volume=-6
            <region> sample=high.wav seq_position=2
            <region> sample=*sine
            """);
        var bank = Read(At("tone.sfz"));
        Assert.Equal("tone", bank.Name);
        Assert.Equal(2, bank.Zones.Count);
        var (soft, hard) = (bank.Zones[0], bank.Zones[1]);
        Assert.Equal((1, 90, 67, -35.0, 0.3), (soft.Soft, soft.Loud, soft.Root, soft.Cents, soft.Release));
        Assert.Equal((1, 0, 4410), (soft.Loop, soft.Start, soft.End)); // places move along with the rate
        Assert.Equal((0, 127, 70, 0), (hard.Low, hard.High, hard.Root, hard.Loop));
        Assert.Equal(Math.Pow(10, -0.3), hard.Gain, 1e-9);
        Assert.NotEqual(hard.Left, hard.Right);
        Check(bank);
    }

    [Fact]
    public void ALoopInTheWavFileCounts()
    {
        Sounds.Wav(At("a.wav"), 44100, Sounds.Tone(400, 44100, 0.1));
        // the smpl part of a wav file: 28 bytes, one loop, 4 bytes, then its id, kind, start and end
        var words = new int[15];
        (words[7], words[11], words[12]) = (1, 100, 1099);
        byte[] all = [.. File.ReadAllBytes(At("a.wav")), .. "smpl"u8, .. BitConverter.GetBytes(60), .. words.SelectMany(BitConverter.GetBytes)];
        BitConverter.GetBytes(all.Length - 8).CopyTo(all, 4);
        File.WriteAllBytes(At("a.wav"), all);
        File.WriteAllText(At("a.sfz"), "<region> sample=a.wav");
        var zone = Assert.Single(Read(At("a.sfz")).Zones);
        Assert.Equal((1, 100, 1100), (zone.Loop, zone.Start, zone.End));
    }

    [Fact]
    public void DamagedSfzFilesNeverCrash()
    {
        Sounds.Wav(At("a.wav"), 44100, Sounds.Tone(400, 44100, 0.05));
        const string good = "#define $R 60\n<control> default_path=\n<global> tune=5\n<group> lovel=1 hivel=90\n<region> sample=a.wav pitch_keycenter=$R loop_mode=loop_continuous loop_start=0 loop_end=900\n<region> sample=a.wav lokey=c4 hikey=c5 volume=-6 pan=20\n";
        string[] bits = ["<region>", "=", "99999999999999999999", "-1", "$R", "\n", "NaN", "1e999", "<"];
        var random = new Random(5);
        var opened = 0;
        for (var i = 0; i < 300; i++)
        {
            var bad = good;
            for (var k = 0; k < 3; k++) { var at = random.Next(bad.Length); bad = bad[..at] + bits[random.Next(bits.Length)] + bad[Math.Min(bad.Length, at + random.Next(9))..]; }
            File.WriteAllText(At("bad.sfz"), bad);
            try { Check(Read(At("bad.sfz"))); opened++; } catch (SongError) { }
        }
        Assert.InRange(opened, 1, 300);
    }

    [Theory]
    [InlineData("""..\..\secret.wav""")]
    [InlineData("../../secret.wav")]
    public void AnSfzCannotReachOutside(string sample)
    {
        Directory.CreateDirectory(At("Songs", "harp"));
        Sounds.Wav(At("secret.wav"), 44100, Sounds.Tone(400, 44100, 0.05));
        File.WriteAllText(At("Songs", "harp", "harp.sfz"), $"<region> sample={sample}");
        var (found, missing) = new SampleShelf(files).Open(Reader.Shared.Read("sample s: harp/harp.sfz\ns: C4"), At("Songs"), [At("Songs")]);
        Assert.Empty(found.Banks);
        Assert.Contains("is outside the songs folder.", missing["s"]);
        Assert.Single(new SampleShelf(files).Open(Reader.Shared.Read("sample s: harp/harp.sfz\ns: C4"), At("Songs")).Materials.Banks);
    }

    [Fact]
    public void TheEnginePlaysABank()
    {
        var path = Font();
        const string song = "tempo 60\nmaster: space 0\nsample s: tone.sf2\ns reverb 0: A4 -";
        var found = new SampleShelf(files).Open(Reader.Shared.Read(song), Path.GetDirectoryName(path));
        Assert.Empty(found.Missing);
        using var script = new Script(["tables", "reader", "instruments", "sound", "session"], "Studio");
        var whole = (Microsoft.ClearScript.ScriptObject)script.Call(script.Root, "Whole", song, found.Materials.Hand(script), -1, false)!;
        var bar = (Microsoft.ClearScript.ScriptObject)script.Call(whole, "next")!;
        var left = script.Floats(bar["L"]);
        Assert.Equal(440, Sounds.Hertz(left, 440), 0.5);
        Assert.True(left[44100..52920].Max() > 0.02, "it goes on past its recording");
    }

    [Fact]
    public void WhetherAFileIsAllowedIsAskedBeforeItIsLookedAt()
    {
        File.WriteAllText(At("a.sfz"), @"<region> sample=\\server\share\a.wav");
        string? asked = null;
        Assert.Throws<SongError>(() => Read(At("a.sfz"), allowed: path => { asked = path; return false; }));
        Assert.Equal("//server/share/a.wav", asked);
    }

    [Fact]
    public void ManyWordsAndManyRegionsAreNoWork()
    {
        var text = new StringBuilder("<global>\n");
        for (var i = 0; i < 20000; i++) text.Append(System.Globalization.CultureInfo.InvariantCulture, $"a{i}=1\n");
        for (var i = 0; i < 20000; i++) text.Append("<region>\n");
        File.WriteAllText(At("a.sfz"), text.ToString());
        var clock = Stopwatch.StartNew();
        Assert.Throws<SongError>(() => Read(At("a.sfz")));
        Assert.InRange(clock.Elapsed.TotalSeconds, 0, 3);
    }

    [Fact]
    public void ManySlowLinesAreGivenUpTogether()
    {
        File.WriteAllText(At("a.sfz"), string.Concat(Enumerable.Repeat("a=b" + new string(' ', 12000) + ".\n", 300)));
        var clock = Stopwatch.StartNew();
        Assert.Throws<SongError>(() => Read(At("a.sfz")));
        Assert.InRange(clock.Elapsed.TotalSeconds, 0, 9);
    }

    [Fact]
    public void ASoundFontOfNothingIsRefusedAtOnce()
    {
        using (var file = File.Create(At("a.sf2")))
        {
            file.Write("RIFF\0\0\0\0sfbk"u8);
            file.SetLength(40_000_000);
        }
        var clock = Stopwatch.StartNew();
        Assert.Equal("this SoundFont is damaged.", Assert.Throws<SongError>(() => Read(At("a.sf2"))).Message);
        Assert.InRange(clock.Elapsed.TotalSeconds, 0, .5);
    }
}
