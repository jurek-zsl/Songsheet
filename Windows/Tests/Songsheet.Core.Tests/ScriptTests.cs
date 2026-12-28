using Microsoft.ClearScript;
using Songsheet.Core;

namespace Songsheet.Core.Tests;

public class ScriptTests
{
    [Fact]
    public void ReaderAnswers()
    {
        using var s = new Script(["tables", "reader", "pages"], "Pages");
        Assert.Contains("\"events\":3", (string)s.Call(s.Root, "report", "piano: C4 E4 G4")!);
    }

    [Fact]
    public void ABarIsMade()
    {
        using var s = new Script(["tables", "reader", "instruments", "sound", "session"], "Studio");
        var whole = (ScriptObject)s.Call(s.Root, "Whole", "tempo 240\npiano: C4 E4 G4 .", s.Object(), -1, false)!;
        var bar = (ScriptObject)s.Call(whole, "next")!;
        var left = s.Floats(bar["L"]);
        Assert.Equal(44100, left.Length);
        Assert.True(left.Max(Math.Abs) > 0.01f);
    }

    /// Host objects would hide their keys from the engine.
    [Fact]
    public void WhatIsHandedOverIsPlainJavaScript()
    {
        using var s = new Script(["tables", "reader", "pages"], "Pages");
        var o = s.Object();
        o["a"] = s.Floats32([1f, 2f]);
        Assert.Equal([1f, 2f], s.Floats(o["a"]));
        Assert.Equal("a", s.Evaluate("(o) => Object.keys(o).join()", o));
        Assert.Equal(true, s.Evaluate("(a) => Array.isArray(a) && a.length === 2 && a[1] === 'x'", s.Array(1, "x")));
        Assert.Equal([7, 8], s.Bytes(s.Bytes8([7, 8])));
    }

    [Fact]
    public void AnErrorIsInWords()
    {
        using var s = new Script(["tables", "reader", "pages"], "Pages");
        var e = Assert.Throws<SongError>(() => s.Call(s.Root, "nothing"));
        Assert.StartsWith("The sound engine stopped:", e.Message);
    }

    [Fact]
    public void AMissingFileIsNamed()
    {
        var e = Assert.Throws<SongError>(() => Shipped.Text("Engine/none.js"));
        Assert.Equal("Songsheet is not complete: Engine/none.js is missing. Install it again.", e.Message);
    }
}
