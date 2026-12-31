using System.Diagnostics;
using System.Text;

namespace Songsheet.Core.Tests;

public class ToolTests : Home
{
    private sealed record Said(int Code, byte[] Bytes, string Errors)
    {
        public string Text => Encoding.UTF8.GetString(Bytes);
    }

    private static readonly string program = Path.Combine(AppContext.BaseDirectory, OperatingSystem.IsWindows() ? "noctave.exe" : "noctave");

    private Said Run(params string[] words)
    {
        var start = new ProcessStartInfo(program, words) { RedirectStandardOutput = true, RedirectStandardError = true, StandardErrorEncoding = Encoding.UTF8, WorkingDirectory = Folder };
        start.Environment["LC_ALL"] = "pl_PL.UTF-8"; // a comma in numbers; Windows takes this from the user's own settings
        using var process = Process.Start(start)!;
        var errors = process.StandardError.ReadToEndAsync();
        using var bytes = new MemoryStream();
        process.StandardOutput.BaseStream.CopyTo(bytes);
        process.WaitForExit();
        return new(process.ExitCode, bytes.ToArray(), errors.Result);
    }

    private string Song(string text, params string[] names)
    {
        var path = At(names.Length == 0 ? ["a.song"] : names);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, text);
        return path;
    }

    [Fact]
    public void CheckGivesTheProblemAndExitCode1()
    {
        var path = Song("piano: C4 H9");
        var said = Run("check", path);
        Assert.Equal(1, said.Code);
        Assert.StartsWith($"{path}:1: ", said.Text);
        Assert.EndsWith(" 1 problems\n", said.Text);
        Assert.DoesNotContain('\r', said.Text);
    }

    [Fact]
    public void NumbersHaveADotOnAPolishPC()
    {
        var said = Run("check", Song(Tiny));
        Assert.Equal((0, "2 bars, 2.0 seconds, 9 notes and hits, 0 problems\n"), (said.Code, said.Text));
        Assert.Matches(@"""loudness_lufs"": -\d+\.\d", Run("measure", At("a.song")).Text);
    }

    [Fact]
    public void FoldersWithSpacesAndPolishLetters()
    {
        var path = Song(Tiny, "Zażółć gęślą", "moja piosenka.song");
        var target = At("Zażółć gęślą", "głośno 🎹.wav");
        var said = Run("save", path, target);
        Assert.Equal((0, target + "\n", ""), (said.Code, said.Text, said.Errors));
        Assert.True(new FileInfo(target).Length > 100_000);
        Assert.Equal(At("Zażółć gęślą", "out") + "\n", Run("save", "Zażółć gęślą/moja piosenka.song", "Zażółć gęślą/out").Text);
        Assert.Equal(4, Directory.GetFiles(At("Zażółć gęślą", "out")).Length);
    }

    [Fact]
    public void OutputIsUtf8WithoutMark()
    {
        var said = Run("guide");
        Assert.True(said.Bytes.AsSpan().StartsWith("# Noctave 2.0"u8));
        Assert.Equal(Shipped.Guide() + "\n", said.Text);
    }

    [Fact]
    public void ImportNeverReplaces()
    {
        Assert.Equal(0, Run("save", Song(Tiny), At("a.mid")).Code);
        Assert.Equal((0, At("b.song") + "\n"), (Run("import", At("a.mid"), At("b.song")) is var first ? first.Code : 0, first.Text));
        var before = File.ReadAllText(At("b.song"));
        Assert.Contains("[a]", before);
        var second = Run("import", At("a.mid"), At("b.song"));
        Assert.Equal((1, "", At("b.song") + " is there already.\n"), (second.Code, second.Text, second.Errors));
        Assert.Equal(before, File.ReadAllText(At("b.song")));
    }

    [Fact]
    public void ALoopOfOnePart()
    {
        Song(Tiny);
        Assert.Equal((0, At("b.wav") + "\n"), (Run("loop", "a.song", "b.wav", "b") is var said ? said.Code : 0, said.Text));
        Assert.Equal(44 + 44100 * 4 + 68, new FileInfo(At("b.wav")).Length);
        Assert.Equal("There is no part called \"z\".\n", Run("loop", "a.song", "c.wav", "z").Errors);
        Assert.Equal("A loop is a wav file, so the file name ends in .wav.\n", Run("loop", "a.song", "c.m4a").Errors);
    }

    [Fact]
    public void MistakesAreExplained()
    {
        Assert.StartsWith("noctave guide  ", Run().Errors);
        Assert.StartsWith("noctave guide  ", Run("check").Errors);
        Assert.Equal((1, At("none.song") + " could not be read.\n"), (Run("check", "none.song") is var none ? none.Code : 0, none.Errors));
        Song(Tiny);
        Assert.Equal("There is no part called \"z\".\n", Run("measure", "a.song", "z").Errors);
        Assert.StartsWith("The file name ends in .wav", Run("save", "a.song", "a.ogg").Errors);
        Song("sample s: none.wav\ns: x", "b.song");
        Assert.Equal("The sound file for \"s\" could not be opened: there is no file at none.wav.\n", Run("check", "b.song").Errors);
    }

    [Fact]
    public void ASongThatHasOnlyBegunIsChecked()
    {
        var said = Run("check", Song("tempo 90>120"));
        Assert.Equal((0, ""), (said.Code, said.Errors));
        Assert.StartsWith("0 bars, 0.0 seconds", said.Text);
    }

    [Fact]
    public void APathThatCannotBeIsNoCrash()
    {
        var said = Run("check", Song("sample s: ~/a\0b.wav\ns: x"));
        Assert.DoesNotContain("   at ", said.Errors);
        Assert.InRange(said.Code, 0, 1);
    }

    [Fact]
    public void SecondsWithACommaAreNotFifteen() => Assert.Equal("\"1,5\" is not a number of seconds.", Run("play", Song("piano: C4"), "1,5").Errors.Trim());
}
