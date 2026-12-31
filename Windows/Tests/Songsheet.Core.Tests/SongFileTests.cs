namespace Songsheet.Core.Tests;

public class SongFileTests : Home
{
    private string Song => At("a.song");

    [Fact]
    public void AByteOrderMarkIsNotInTheText()
    {
        File.WriteAllBytes(Song, [0xEF, 0xBB, 0xBF, .. "piano: C4 H9\r\n"u8]);
        var song = SongFile.Read(Song);
        Assert.Equal("piano: C4 H9\n", song.Text);
        Assert.True(song.Crlf);
        Assert.Equal(10, Assert.Single(Reader.Shared.Read(song.Text).Problems).Start);
    }

    [Fact]
    public void ANotepadUnicodeFileIsRead()
    {
        File.WriteAllText(Song, "// ż\npiano: C4", System.Text.Encoding.Unicode);
        Assert.Equal("// ż\npiano: C4", SongFile.Read(Song).Text);
    }

    [Fact]
    public void LineEndingsStay()
    {
        SongFile.Write(Song, "a\nż\n", crlf: true);
        Assert.Equal("a\r\nż\r\n"u8.ToArray(), File.ReadAllBytes(Song));
        SongFile.Write(Song, "a\nb\n", crlf: false);
        Assert.Equal("a\nb\n"u8.ToArray(), File.ReadAllBytes(Song));
        Assert.Single(Directory.GetFileSystemEntries(Folder)); // nothing left beside it
    }

    [Fact]
    public void AFileThatIsNotTextIsRefused()
    {
        File.WriteAllBytes(Song, [0xC3, 0x28, 0xFF, 0x00]);
        Assert.Equal("a.song could not be read as text.", Assert.Throws<SongError>(() => SongFile.Read(Song)).Message);
        Assert.Equal("none.song could not be read as text.", Assert.Throws<SongError>(() => SongFile.Read(At("none.song"))).Message);
    }

    [Fact]
    public void TheVersionBeforeIsKept()
    {
        File.WriteAllText(Song, "one");
        SongFile.KeepVersion(Song);
        SongFile.KeepVersion(Song);
        File.WriteAllText(Song, "two");
        var kept = Directory.GetFiles(Places.EarlierVersions);
        Assert.Equal(2, kept.Length);
        Assert.All(kept, f => Assert.Equal("one", File.ReadAllText(f)));
        Assert.All(kept, f => Assert.StartsWith("a 20", Path.GetFileName(f)));
    }

    [Fact]
    public void TheSongsFolderCanBeChosen()
    {
        Assert.Equal(At("Songs"), Places.Songs);
        Places.Songs = At("Elsewhere");
        Assert.Equal(At("Elsewhere"), Places.Songs);
        File.WriteAllText(At("settings.json"), "broken");
        Assert.Equal(At("Songs"), Places.Songs);
    }

    [Fact]
    public void ANewFileIsWholeOrNotThere()
    {
        SongFile.Create(Song, "a\nż\n");
        Assert.Equal("a\nż\n"u8.ToArray(), File.ReadAllBytes(Song));
        Assert.ThrowsAny<IOException>(() => SongFile.Create(Song, "other")); // it never replaces one
        Assert.Equal("a\nż\n"u8.ToArray(), File.ReadAllBytes(Song));
        Assert.ThrowsAny<Exception>(() => SongFile.Create(At("b.song"), new string('a', 100_000) + "\ud83c")); // it stops in the middle
        Assert.Equal([Song], Directory.GetFileSystemEntries(Folder));
    }
}
