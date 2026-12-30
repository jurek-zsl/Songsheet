namespace Songsheet.Core.Tests;

public class FileWorkTests : Home
{
    private string Made(string name, string text)
    {
        Directory.CreateDirectory(At(name));
        File.WriteAllText(At(name, "a.wav"), text);
        return At(name);
    }

    /// <summary>A move that is refused some times first, as Windows does now and then.</summary>
    private static Action<string, string> Refused(int times, Func<string, bool>? only = null) => (from, to) =>
    {
        if ((only is null || only(from)) && times-- > 0) throw new UnauthorizedAccessException("denied");
        Directory.Move(from, to);
    };

    [Fact]
    public void ARefusedFolderIsMovedAMomentLater()
    {
        FileWork.MoveFolder(Made("made", "new"), At("Tracks"), Refused(3));
        Assert.Equal("new", File.ReadAllText(At("Tracks", "a.wav")));
        Assert.False(Directory.Exists(At("made")));
    }

    [Fact]
    public void AFolderThatStaysRefusedIsAnError()
    {
        Made("made", "new");
        Assert.Throws<UnauthorizedAccessException>(() => FileWork.MoveFolder(At("made"), At("Tracks"), Refused(int.MaxValue)));
        Assert.Equal("new", File.ReadAllText(At("made", "a.wav")));
        Made("Tracks", "old");
        var tries = 0;
        Assert.Throws<IOException>(() => FileWork.MoveFolder(At("made"), At("Tracks"), (_, _) => { tries++; throw new IOException("there already"); }));
        Assert.Equal(1, tries); // waiting does not help when something is there
    }

    [Fact]
    public void TheOldFolderComesBackWhenTheNewOneCannotBeMoved()
    {
        Made("made", "new");
        Made("Tracks", "old");
        Assert.Throws<UnauthorizedAccessException>(() => FileWork.ReplaceFolder(At("made"), At("Tracks"), At(".old"), Refused(int.MaxValue, from => from == At("made"))));
        Assert.Equal("old", File.ReadAllText(At("Tracks", "a.wav")));
        Assert.False(Directory.Exists(At(".old")));
    }

    [Fact]
    public void TheOldFolderIsNeverLost()
    {
        Made("made", "new");
        Made("Tracks", "old");
        var error = Assert.Throws<SongError>(() => FileWork.ReplaceFolder(At("made"), At("Tracks"), At(".old"), Refused(int.MaxValue, from => from != At("Tracks"))));
        Assert.Equal($"Tracks could not be replaced. What was in it is safe, in {At(".old")}.", error.Message);
        Assert.Equal("old", File.ReadAllText(At(".old", "a.wav")));
    }

    [Fact]
    public void AFileThatIsStillBeingReadHoldsItsFolderForAMoment()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows holds files.");
        Made("made", "new");
        var reader = File.OpenRead(At("made", "a.wav"));
        Assert.ThrowsAny<Exception>(() => Directory.Move(At("made"), At("Tracks")));
        using var later = new Timer(_ => reader.Dispose(), null, 100, Timeout.Infinite);
        FileWork.MoveFolder(At("made"), At("Tracks"));
        Assert.Equal("new", File.ReadAllText(At("Tracks", "a.wav")));
    }
}
