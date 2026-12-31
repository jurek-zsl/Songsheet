using System.Globalization;

namespace Songsheet.Core.Tests;

public class ReaderTests
{
    private const string Tiny = "tempo 240\nplay: a, b\n[a]\npiano: C4 E4 G4 .\n[b]\nbass: C2 - G2 .\nkick: x x x x";

    private static string Apply(string text, TextChange? change)
    {
        Assert.NotNull(change);
        return change.In(text);
    }

    [Fact]
    public void ReaderSaysWhatAndWhere()
    {
        var text = "tempo 100\npiano: C4 H9 é C4\nkazoo: C4";
        var report = Reader.Shared.Read(text);
        Assert.Equal(["H9", "é", "kazoo"], report.Problems.Select(p => text.Substring(p.Range.Start, p.Range.Length)));
        Assert.Equal(2, text.LineAndColumn(report.Problems[1].Start).Line);
        Assert.Equal(1, text.LineAndColumn(report.Problems[2].Start).Column);
        Assert.Equal(2, report.Events);
    }

    [Fact]
    public void PartsAreFoundByNameAndNumber()
    {
        var report = Reader.Shared.Read(Tiny);
        Assert.Equal(1, report.Place(" B "));
        Assert.Equal(0, report.Place("1"));
        Assert.Null(report.Place("c"));
        Assert.Null(report.Place("3"));
        Assert.Equal(2, report.Seconds, 1e-9);
    }

    [Fact]
    public void TracksAndPartsAreAllThere()
    {
        var report = Reader.Shared.Read(Tiny);
        Assert.Equal(["a", "b"], report.Sections.Select(s => s.Name));
        Assert.Equal(["bass", "kick"], report.Sections[1].Tracks.Select(id => report.TrackOf(id)!.Name));
        Assert.Equal("kick 909", Assert.Single(Reader.Shared.Read("kick 909: x . x .").Tracks).Name);
        Assert.False(report.NeedsFiles);
        Assert.True(Reader.Shared.Read("sample a: a.wav\na: x").NeedsFiles);
    }

    [Fact]
    public void PlacesAreRightAfterEmojiAndWithWindowsLines()
    {
        var text = "// 🎹 ż\r\npiano: C4 H9";
        var problem = Assert.Single(Reader.Shared.Read(text).Problems);
        Assert.Equal((2, 11), text.LineAndColumn(problem.Start));
        Assert.Equal((1, 6), text.LineAndColumn(text.IndexOf('ż'))); // the piano is one sign, though it is two units long
    }

    [Fact]
    public void NumbersHaveADotOnAPolishPC()
    {
        var before = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = new("pl-PL");
        try
        {
            var now = Apply("piano: C4", Reader.Shared.Put("piano: C4", 0, Holder.Track(0), "volume", KnobValue.Number(62.5)));
            Assert.Equal("piano volume 62.5: C4", now);
            var report = Reader.Shared.Read(now);
            Assert.Empty(report.Problems);
            Assert.Equal(62.5, report.Tracks[0].Knobs["volume"].From);
        }
        finally { CultureInfo.CurrentCulture = before; }
    }

    [Fact]
    public void KnobsMoveAndGoAway()
    {
        Assert.Equal("piano volume 20>80: C4", Apply("piano: C4", Reader.Shared.Put("piano: C4", 0, Holder.Track(0), "volume", KnobValue.Number("20>80"))));
        Assert.True(Reader.Shared.Read("piano volume 20>80: C4").Tracks[0].Knobs["volume"].Moves);
        Assert.Equal("piano: C4", Apply("piano volume 62: C4", Reader.Shared.Put("piano volume 62: C4", 0, Holder.Track(0), "volume", KnobValue.Nothing)));
        Assert.True(Reader.Shared.Read(Apply("piano: C4", Reader.Shared.Put("piano: C4", 0, Holder.Track(0), "mute", KnobValue.Word))).Tracks[0].Mute);
    }

    [Fact]
    public void ClickingAStepChangesTheLine()
    {
        var song = "kick: x . . .";
        var now = Apply(song, Reader.Shared.Step(song, 0, 0, BeatStep.Next(1)));
        Assert.Equal("kick: x x . .", now);
        Assert.Equal(["x", "x", ".", "."], Assert.Single(Reader.Shared.Beat(now, 0, 0)).Cells!);
        Assert.Equal(8, Assert.Single(Reader.Shared.Beat(Apply(song, Reader.Shared.Step(song, 0, 0, BeatStep.Finer)), 0, 0)).Cells!.Count);
    }

    [Fact]
    public void LinesTempoAndSoundsAreAdded()
    {
        Assert.Equal(90, Reader.Shared.Read(Apply("tempo 120\npiano: C4", Reader.Shared.SetTempo("tempo 120\npiano: C4", 0, 90))).Tempo);
        Assert.Equal(2, Reader.Shared.Read(Apply("piano: C4", Reader.Shared.AddSound("piano: C4", 0, "bass"))).Tracks.Count);
        Assert.Contains("kick: x . x .", Apply("piano: C4", Reader.Shared.AddLine("piano: C4", 0, "kick: x . x .")));
        Assert.True(Reader.Shared.Read(Reader.Shared.Taste("piano: C4", "flute")).Events > 0);
    }

    [Fact]
    public void WordsHaveTheirColours()
    {
        var text = "// hi\n[a]\npiano: C4 .";
        var marks = Reader.Shared.Marks(text);
        string Said(Ink ink) => string.Join(" ", marks.Where(m => m.Ink == ink).Select(m => text.Substring(m.Range.Start, m.Range.Length)));
        Assert.Equal("// hi", Said(Ink.Comment));
        Assert.Contains("C4", Said(Ink.Note));
        Assert.Contains("a", Said(Ink.Section));
    }

    [Fact]
    public void TheCatalogKnowsTheLanguage()
    {
        var all = Reader.Shared.Catalog;
        Assert.StartsWith("2.0", all.Version);
        Assert.True(all.Sounds.Count > 60);
        Assert.Contains("piano", all.Groups.SelectMany(g => g.Sounds));
        Assert.Contains("909", all.Kits.Keys);
        Assert.Equal((0, 200), (all.Knobs["volume"].Low, all.Knobs["volume"].High));
        Assert.NotEmpty(all.Knobs["volume"].About);
        Assert.NotEmpty(all.More);
    }

    [Fact]
    public void ScalaIsRecognised()
    {
        Assert.True(Reader.Shared.IsScala("! two.scl\nTwo notes\n 2\n 3/2\n 2/1\n"));
        Assert.False(Reader.Shared.IsScala("not a scale"));
    }

    [Fact]
    public void ManyThreadsCanRead() =>
        Parallel.For(0, 40, i => Assert.Equal(i % 5 + 1, Reader.Shared.Read("piano: " + string.Join(" ", Enumerable.Repeat("C4", i % 5 + 1))).Events));

    [Theory]
    [InlineData("tempo 90>120")]
    [InlineData("tempo 90>120\n[a]\n[b]\npiano: C4")]
    public void ASongThatHasOnlyBegunIsRead(string text)
    {
        var report = Reader.Shared.Read(text);
        Assert.All(report.Sections, s => Assert.True(double.IsFinite(s.Seconds) && s.Tempo is >= 90 and <= 120, $"{s.Seconds} seconds at {s.Tempo}"));
        Assert.True(double.IsFinite(report.Seconds));
        Assert.Equal(0, report.Sections[0].Seconds);
    }

    [Fact]
    public void HalfAnEmojiIsAProblemAndNoCrash()
    {
        var problem = Assert.Single(Reader.Shared.Read("piano: C4 \ud83c").Problems);
        Assert.Equal(new TextRange(10, 1), problem.Range);
        Assert.Contains("\ufffd", problem.Text);
    }

    [Fact]
    public void ABackslashBeforeAUIsLeftAlone() => Assert.Contains(@"\ud83c", Assert.Single(Reader.Shared.Read(@"piano: C4 \ud83c").Problems).Text);
}
