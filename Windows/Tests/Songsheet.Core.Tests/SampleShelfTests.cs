namespace Songsheet.Core.Tests;

public class SampleShelfTests : Home
{
    private readonly SampleShelf shelf = new(new PlainFiles());
    private readonly string songs;

    public SampleShelfTests() => Directory.CreateDirectory(songs = At("Songs"));

    private static Report Read(string text) => Reader.Shared.Read(text);

    [Fact]
    public void FilesAreFoundOnlyWhereAllowed()
    {
        var tone = Sounds.Tone(440, 44100, 0.5);
        Sounds.Wav(At("hit.wav"), 44100, tone);
        File.Copy(At("hit.wav"), Path.Combine(songs, "hit.wav"));
        var near = shelf.Open(Read($"sample a: hit.wav\nsample b: {At("hit.wav")}\nsample c: none.wav"), songs, [songs]);
        Assert.Equal(["a"], near.Materials.Waves.Keys);
        Assert.Equal(["b", "c"], near.Missing.Keys.Order());
        Assert.Equal($"The sound file for \"b\" could not be opened: {At("hit.wav")} is outside the songs folder.", near.Missing["b"]);
        Assert.Equal("The sound file for \"c\" could not be opened: there is no file at none.wav.", near.Missing["c"]);
        Assert.Single(shelf.Open(Read($"sample b: {At("hit.wav")}"), null).Materials.Waves);
        Assert.Contains("save the song first", shelf.Open(Read("sample a: hit.wav"), null).Missing["a"]);
    }

    [Fact]
    public void TheEngineSoundsWithTheFile()
    {
        Sounds.Wav(At("hit.wav"), 44100, Sounds.Tone(440, 44100, 0.5));
        var materials = shelf.Open(Read("sample a: hit.wav"), Folder).Materials;
        using var script = new Script(["tables", "reader", "instruments", "sound", "session"], "Studio");
        var whole = (Microsoft.ClearScript.ScriptObject)script.Call(script.Root, "Whole", "sample a: hit.wav\ntempo 240\na: C4 1 x .", materials.Hand(script), -1, false)!;
        var bar = (Microsoft.ClearScript.ScriptObject)script.Call(whole, "next")!;
        Assert.True(script.Floats(bar["L"]).Max(Math.Abs) > 0.01f);
    }

    [Fact]
    public void SoundGoesThroughSixteenBitsAndOneSideBecomesTwo()
    {
        Sounds.Wav(At("two.wav"), 44100, [0.5f, -0.25f], [0f, 1f]);
        var two = new PlainFiles().Read(At("two.wav"));
        Assert.Equal(2, two.Left.Length);
        Assert.Equal(0.5, two.Left[0], 1e-4);
        Assert.Equal(1.0, two.Right[1], 1e-4);
        Assert.All(two.Left, x => Assert.Equal(Math.Round(x * 32768), x * 32768));
        Sounds.Wav(At("one.wav"), 44100, [0.5f, -0.25f]);
        var one = new PlainFiles().Read(At("one.wav"));
        Assert.Equal(one.Left, one.Right);
    }

    [Fact]
    public void ASoundOf48000BecomesOneOf44100()
    {
        Sounds.Wav(At("a.wav"), 48000, Sounds.Tone(440, 48000, 1));
        var wave = new PlainFiles().Read(At("a.wav"));
        Assert.InRange(wave.Left.Length, 44098, 44102);
        Assert.Equal(440, Sounds.Hertz(wave.Left, 440), 0.05);
        Assert.Equal(48000, new PlainFiles().RateOf(At("a.wav")));
        // it begins where it began: the first top is a quarter of a wave in
        Assert.Equal(44100 / 440.0 / 4, Array.IndexOf(wave.Left, wave.Left[..50].Max()), 1.5);
    }

    [Fact]
    public void AnAiffIsRead()
    {
        short[] samples = [0, 1000, -32768, 32767, -5];
        Sounds.Aiff(At("a.aiff"), 44100, samples);
        Assert.Equal(samples.Select(x => x / 32768f), new PlainFiles().Read(At("a.aiff")).Left);
    }

    [Fact]
    public void OtherAndDamagedFilesAreRefused()
    {
        File.WriteAllText(At("a.wav"), "not a sound");
        Assert.Contains("this is not a sound file Windows can read.", shelf.Open(Read("sample a: a.wav"), Folder).Missing["a"]);
        Sounds.Wav(At("b.wav"), 44100, new float[0]);
        Assert.Contains("this sound file is empty.", shelf.Open(Read("sample b: b.wav"), Folder).Missing["b"]);
        Sounds.Wav(At("c.wav"), 1000, new float[601_000]);
        Assert.Contains("sound files can be ten minutes long at most.", shelf.Open(Read("sample c: c.wav"), Folder).Missing["c"]);
    }

    [Fact]
    public void AChangedFileIsReadAgain()
    {
        Sounds.Wav(At("a.wav"), 44100, new float[10]);
        Assert.Equal(10, shelf.Open(Read("sample a: a.wav"), Folder).Materials.Waves["a"].Left.Length);
        Sounds.Wav(At("a.wav"), 44100, new float[20]);
        File.SetLastWriteTimeUtc(At("a.wav"), DateTime.UtcNow.AddMinutes(1));
        Assert.Equal(20, shelf.Open(Read("sample a: a.wav"), Folder).Materials.Waves["a"].Left.Length);
    }

    [Fact]
    public void ScalaFiles()
    {
        File.WriteAllText(At("two.scl"), "! two.scl\nTwo notes\n 2\n 3/2\n 2/1\n");
        File.WriteAllText(At("bad.scl"), "not a scale");
        var report = Read("scale two: two.scl\nscale bad: bad.scl\nscale none: none.scl\nkey C two\npiano: 1 2");
        Assert.Empty(report.Problems);
        var found = shelf.Open(report, Folder);
        Assert.Equal(["scale bad", "scale none"], found.Missing.Keys.Order());
        Assert.Equal(["two.scl"], found.Materials.Scales.Keys);
        Assert.Equal(2, report.SampleAt["scale bad"].Length);
    }

    [Fact]
    public void WindowsPathsWork()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has these.");
        Directory.CreateDirectory(At("My Zażółć"));
        Sounds.Wav(At("My Zażółć", "hit one.wav"), 44100, new float[10]);
        Assert.Empty(shelf.Open(Read($"sample a: {At("My Zażółć", "hit one.wav")}"), null).Missing);
        Assert.Empty(shelf.Open(Read(@"sample a: My Zażółć\hit one.wav"), Folder).Missing);
    }

    [Theory, InlineData("a.wav"), InlineData("a.aif")]
    public void AFileThatIsNoSoundIsLetGo(string name)
    {
        File.WriteAllText(At(name), "la la la");
        Assert.Throws<SongError>(() => new PlainFiles().Read(At(name)));
        File.Open(At(name), FileMode.Open, FileAccess.ReadWrite, FileShare.None).Dispose(); // nobody holds it any more
    }

    /// <summary>A wav file with any head, also a wrong one.</summary>
    private string Wav(int rate, short sides, short bits, short kind, byte[] data)
    {
        using var file = new BinaryWriter(File.Create(At("odd.wav")));
        file.Write("RIFF"u8); file.Write(36 + data.Length); file.Write("WAVEfmt "u8); file.Write(16); file.Write(kind); file.Write(sides); file.Write(rate);
        file.Write(rate * 4); file.Write((short)(sides * bits / 8)); file.Write(bits); file.Write("data"u8); file.Write(data.Length); file.Write(data);
        return At("odd.wav");
    }

    [Theory]
    [InlineData(100_000_000, 1)]
    [InlineData(44100, 16000)]
    public void AHeadThatPromisesTooMuchIsRefused(int rate, short sides) =>
        Assert.Equal("this kind of sound file cannot be used.", Assert.Throws<SongError>(() => new PlainFiles().Read(Wav(rate, sides, 16, 1, new byte[2 * sides]))).Message);

    [Theory]
    [InlineData(44100)]
    [InlineData(48000)]
    public void OneBrokenNumberDoesNotSilenceTheSong(int rate)
    {
        var sound = Sounds.Tone(440, rate, 0.3);
        (sound[2000], sound[2100], sound[2200]) = (float.NaN, float.PositiveInfinity, float.NegativeInfinity);
        var path = Wav(rate, 1, 32, 3, [.. sound.SelectMany(BitConverter.GetBytes)]);
        Assert.All(new PlainFiles().Read(path).Left, v => Assert.True(float.IsFinite(v)));
        const string song = "tempo 240\nsample s: odd.wav\ns: x . . . | . . . .\npiano: C4 E4 G4 C5 | C4 E4 G4 C5";
        using var render = new Render(song, shelf.Open(Read(song), Folder).Materials);
        for (var i = 0; i < 2; i++) Assert.InRange(render.Next()!.Left.Max(), 0.01f, 1f);
    }
}
