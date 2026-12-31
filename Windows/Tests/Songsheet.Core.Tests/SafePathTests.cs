namespace Songsheet.Core.Tests;

public class SafePathTests : Home
{
    private readonly string songs, other;

    public SafePathTests()
    {
        (songs, other) = (At("Songs"), At("Songs2"));
        Directory.CreateDirectory(songs);
        Directory.CreateDirectory(other);
    }

    [Fact]
    public void OnlyInsideTheFolder()
    {
        Assert.True(SafePath.IsInside(Path.Combine(songs, "a", "b.song"), songs));
        Assert.False(SafePath.IsInside(Path.Combine(other, "x.wav"), songs));
        Assert.False(SafePath.IsInside(Path.Combine(songs, "..", "Songs2", "x.wav"), songs));
        Assert.False(SafePath.IsInside(songs, songs));
    }

    [Fact]
    public void LinksAreFollowed()
    {
        Link(Path.Combine(songs, "link"), other, folder: true);
        Assert.False(SafePath.IsInside(Path.Combine(songs, "link", "x.wav"), songs));
        Assert.False(SafePath.IsInside(Path.Combine(songs, "link", "new", "x.wav"), songs));
        // to nowhere, and one that goes round
        Link(Path.Combine(songs, "nowhere.song"), Path.Combine(other, "made.song"));
        Assert.False(SafePath.IsInside(Path.Combine(songs, "nowhere.song"), songs));
        Link(Path.Combine(songs, "round.song"), "round2.song");
        Link(Path.Combine(songs, "round2.song"), "round.song");
        Assert.False(SafePath.IsInside(Path.Combine(songs, "round.song"), songs));
        // a link that stays inside is fine
        File.WriteAllText(Path.Combine(songs, "real.song"), "C4");
        Link(Path.Combine(songs, "near.song"), "real.song");
        Assert.True(SafePath.IsInside(Path.Combine(songs, "near.song"), songs));
        Assert.Equal(Path.Combine(songs, "real.song"), SafePath.Real(Path.Combine(songs, "near.song")));
    }

    [Theory]
    [InlineData("CON")]
    [InlineData("nul.song")]
    [InlineData("COM1")]
    [InlineData("LPT9.txt")]
    [InlineData("aux .song")]
    public void DeviceNamesAreChanged(string name) => Assert.StartsWith("_", SafePath.Clean(name));

    [Theory]
    [InlineData("a:b?c*", "a-b-c-")]
    [InlineData("song. ", "song")]
    [InlineData("..hidden", "hidden")]
    [InlineData("<x>|\"", "-x---")]
    [InlineData("../../Sly", "-..-Sly")]
    [InlineData("a/b\\c\n", "a-b-c-")]
    [InlineData("Console", "Console")]
    [InlineData("Zażółć 🎹", "Zażółć 🎹")]
    public void NamesAreCleaned(string given, string wanted) => Assert.Equal(wanted, SafePath.Clean(given));

    [Fact]
    public void LongNamesAreCutBetweenSigns()
    {
        var name = SafePath.Clean(string.Concat(Enumerable.Repeat("🎹", 100)));
        Assert.Equal(80, new System.Globalization.StringInfo(name).LengthInTextElements);
        Assert.DoesNotContain('\uFFFD', System.Text.Encoding.UTF8.GetString(System.Text.Encoding.UTF8.GetBytes(name)));
    }

    [Theory]
    [InlineData("a.song:b.song")]
    [InlineData("a.song::$DATA")]
    [InlineData("nul")]
    [InlineData("con.song")]
    public void HiddenStreamsAndDevicesAreOutside(string name)
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has these.");
        Assert.False(SafePath.IsInside(Path.Combine(songs, name), songs));
    }

    [Fact]
    public void WindowsPathsAreCompared()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has these.");
        Assert.True(SafePath.IsInside(Path.Combine(songs, "A.SONG").ToUpperInvariant(), songs));
        Assert.False(SafePath.IsInside(@"\\?\" + Path.Combine(songs, "a.song"), songs));
        Assert.False(SafePath.IsInside(@"\\.\" + Path.Combine(songs, "a.song"), songs));
        Junction(Path.Combine(songs, "junction"), other);
        Assert.False(SafePath.IsInside(Path.Combine(songs, "junction", "x.song"), songs));
        Directory.Delete(Path.Combine(songs, "junction")); // clearing up everything at once stops at such a link
    }

    [Fact]
    public void HomeIsWrittenShort()
    {
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        Assert.Equal(Path.Combine(home, "Music", "a.wav"), SafePath.Expand("~/Music/a.wav"));
        Assert.Equal("a~b", SafePath.Expand("a~b"));
    }

    [Fact]
    public void AFolderThatIsNoneHasNothingInside()
    {
        File.WriteAllText(At("mine.txt"), "mine");
        Assert.False(SafePath.IsInside(At("mine.txt"), ""));
        Link(At("one"), At("two"), folder: true);
        Link(At("two"), At("one"), folder: true);
        Assert.False(SafePath.IsInside(At("mine.txt"), At("one")));
        // but a whole disk can be the songs folder
        Assert.True(SafePath.IsInside(At("mine.txt"), Path.GetPathRoot(Folder)!));
    }

    [Fact]
    public void AnImpossiblePathInTheOwnFolderIsNoCrash()
    {
        Assert.Equal("~/a\0b.wav", SafePath.Expand("~/a\0b.wav"));
        Assert.False(SafePath.IsInside(SafePath.Expand("~/a\0b.wav"), Folder));
    }

    [Theory]
    [InlineData(@"\\server\share\a.wav")]
    [InlineData("//server/share/a.wav")]
    [InlineData(@"\\?\UNC\server\share\a.wav")]
    [InlineData(@"\\.\pipe\a.wav")]
    [InlineData(@"Q:\a.wav")]
    public void AnotherComputerOrDiskIsKnownWithoutLooking(string path)
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has these paths.");
        Assert.False(SafePath.MayBeInside(path, songs));
        Assert.True(SafePath.MayBeInside(Path.Combine(songs, "a.wav"), songs));
        Assert.True(SafePath.MayBeInside(@"\\server\share\Songs\a.wav", @"\\server\share\Songs"));
    }
}
