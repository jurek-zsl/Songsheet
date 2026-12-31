using System.Diagnostics;
using Microsoft.ClearScript;

namespace Songsheet.Core.Tests;

/// <summary>A sound output whose clock the test moves by hand.</summary>
public sealed class FakeOutput(bool works = true) : ISoundOutput
{
    private FillSound? fill;
    private long given, heard, said;
    private volatile bool gone;

    public List<float> Got { get; } = [];
    public List<float> Volumes { get; } = [];
    public bool Closed { get; private set; }
    /// <summary>How much the sound system has asked for and not played yet.</summary>
    public int Late { get; init; }
    /// <summary>An output that is gone does not know how far it came, only what it said last.</summary>
    public bool Forgets { get; init; }
    public long Heard => Forgets && gone ? said : said = Interlocked.Read(ref heard);
    public float Volume { set => Volumes.Add(value); }
    public event Action? Lost;

    public bool Open(FillSound fill)
    {
        this.fill = fill;
        return works;
    }
    public void Close() => Closed = true;
    public void Dispose() => Close();
    public void Lose()
    {
        gone = true;
        Lost?.Invoke();
    }

    public void Move(int frames)
    {
        var some = new float[frames * 2];
        some.AsSpan().Fill(9); // what is not written must not stay
        fill!(some);
        Got.AddRange(some);
        given += frames;
        Interlocked.Exchange(ref heard, Math.Max(0, given - Late));
    }
}

public sealed class PlayerTests : IDisposable
{
    private const string Text = "tempo 240\nplay: a, b\n[a]\npiano: C4 E4 G4 . | D4 F4 A4 .\n[b]\nbass: C2 - G2 .\nkick: x x x x";
    private const string Other = "tempo 200\nplay: a, b\n[a]\npiano: C5 E5 G5 . | D5 F5 A5 .\n[b]\nbass: C3 - G2 .\nkick: x . x .";

    private readonly List<FakeOutput> outputs = [];
    private readonly Queue<FakeOutput> next = [];
    private readonly Player player;
    private string? failed;

    public PlayerTests()
    {
        player = new(() =>
        {
            var output = next.Count > 0 ? next.Dequeue() : new FakeOutput();
            lock (outputs) outputs.Add(output);
            return output;
        }, silent: false);
        player.Failed += why => failed = why;
    }
    public void Dispose() => player.Dispose();

    private FakeOutput Output { get { lock (outputs) return outputs[^1]; } }

    private static void Until(Func<bool> done, string what)
    {
        for (var clock = Stopwatch.StartNew(); !done(); Thread.Sleep(1)) if (clock.Elapsed.TotalSeconds > 20) Assert.Fail("waited too long for " + what);
    }

    /// <summary>The same bars from the engine itself, left and right in turn. Each step is a song to change to, and how many bars to make then.</summary>
    private static List<float[]> Bars(params (string Text, int Loop, int Jump, int Many)[] steps)
    {
        using var script = new Script(["tables", "reader", "instruments", "sound", "session"], "Studio");
        var live = (ScriptObject)script.Call(script.Root, "Live")!;
        List<float[]> all = [];
        foreach (var step in steps)
        {
            script.Call(live, "set", step.Text, new Materials().Hand(script), 0, step.Loop, step.Jump);
            for (var i = 0; i < step.Many; i++)
            {
                var bar = (ScriptObject)script.Call(live, "next")!;
                float[] left = script.Floats(bar["L"]), right = script.Floats(bar["R"]);
                all.Add([.. left.Zip(right).SelectMany(pair => new[] { pair.First, pair.Second })]);
            }
        }
        return all;
    }
    private static float[] Joined(IEnumerable<float[]> bars) => [.. bars.SelectMany(b => b)];

    private void Start(Player.Song song, int from = 0)
    {
        player.Play(song, from);
        player.Finish();
        Assert.Null(failed);
        Assert.Single(outputs);
    }

    /// <summary>Lets the clock run to a sample, and never faster than the bars are made.</summary>
    private void MoveTo(long sample, IReadOnlyList<float[]> bars, FakeOutput output, long from = 0)
    {
        for (var at = from + output.Got.Count / 2; at < sample;)
        {
            var step = (int)Math.Min(1000, sample - at);
            Until(() => bars.Take(player.Numbers.Bars).Sum(b => (long)b.Length / 2) >= at + step + 6000, "the next bar");
            output.Move(step);
            at += step;
        }
    }

    private static void Same(ReadOnlySpan<float> expected, ReadOnlySpan<float> got)
    {
        Assert.Equal(expected.Length, got.Length);
        var differs = expected.CommonPrefixLength(got);
        Assert.True(differs == expected.Length, $"sample {differs / 2} differs");
    }

    [Fact]
    public void WhatIsHeardIsWhatWasMade()
    {
        var bars = Bars((Text, -1, 0, 24));
        List<float[]> made = [];
        player.Made += (_, left, right) => made.Add([.. left.Zip(right).SelectMany(pair => new[] { pair.First, pair.Second })]);
        Start(new(Text));
        var twenty = Joined(bars.Take(20));
        MoveTo(twenty.Length / 2, bars, Output);
        Same(twenty, [.. Output.Got]);
        Assert.Equal((0, 0), (player.Numbers.Gaps, player.Numbers.Restarts));
        Assert.Equal([1f], Output.Volumes);
        player.Stop();
        player.Finish();
        Same(twenty, Joined(made.Take(20)));
    }

    [Fact]
    public void AChangeJoinsAtTheNextBarNotMadeYet()
    {
        Start(new(Text) { Version = 1 });
        var made = player.Numbers.Bars; // the clock stands still, so no more are made
        player.Change(new(Other) { Version = 2 });
        player.Finish();
        Assert.Equal(made, player.Numbers.Bars);
        var bars = Bars((Text, -1, 0, made), (Other, -1, -1, 9));
        var until = Joined(bars.Take(made + 5));
        MoveTo(until.Length / 2, bars, Output);
        Same(until, [.. Output.Got]);
        Assert.Equal(0, player.Numbers.Gaps);
        Assert.Equal(2, player.Now()!.Bar.Version);
    }

    [Fact]
    public void AJumpGoesToThatPlace()
    {
        Start(new(Text));
        var made = player.Numbers.Bars;
        player.Change(new(Text), jump: 1);
        player.Finish();
        var bars = Bars((Text, -1, 0, made), (Text, -1, 1, 6));
        MoveTo(Joined(bars.Take(made)).Length / 2 + 100, bars, Output);
        Assert.Equal((1, "b"), (player.Now()!.Bar.Place, player.Now()!.Bar.Name));
    }

    [Fact]
    public void ALoopStaysInItsPart()
    {
        var bars = Bars((Text, 0, 0, 12));
        Start(new(Text) { Loop = 0 });
        HashSet<(int, int)> seen = [];
        long at = 0;
        foreach (var bar in bars.Take(7))
        {
            MoveTo(at + 100, bars, Output);
            seen.Add((player.Now()!.Bar.Place, player.Now()!.Bar.Number % 2));
            at += bar.Length / 2;
        }
        Assert.Equal([(0, 0), (0, 1)], seen.Order());
    }

    [Fact]
    public void ALateBarIsCountedAsAGap()
    {
        Start(new(Text));
        var made = player.Numbers.Bars;
        var bars = Bars((Text, -1, 0, made + 8));
        var ready = Joined(bars.Take(made));
        Output.Move(ready.Length / 2 + 3000); // the clock jumps over the end
        Until(() => player.Numbers.Bars > made, "the bar after the gap");
        Assert.Equal((1, made), (player.Numbers.Gaps, player.Numbers.LastGap));
        Same(ready, Output.Got.Take(ready.Length).ToArray());
        Assert.All(Output.Got.Skip(ready.Length), s => Assert.Equal(0, s));

        Output.Got.Clear();
        Output.Move(30000); // some silence first, so that the bar is whole
        var sound = Output.Got.SkipWhile(s => s == 0).ToArray();
        var after = bars[made].SkipWhile(s => s == 0).ToArray();
        Same(after.AsSpan(0, 10000), sound.AsSpan(0, 10000)); // no bar was left out
        Assert.True(player.IsPlaying);
    }

    [Theory, InlineData(0), InlineData(3)]
    public void ALostOutputGoesOnAtTheSamePlace(int without)
    {
        next.Enqueue(new() { Late = 3000 });
        for (var i = 0; i < without; i++) next.Enqueue(new(works: false)); // no output for a while
        var bars = Bars((Text, -1, 0, 16));
        Start(new(Text));
        var first = Output;
        var middle = bars.Take(5).Sum(b => b.Length / 2) + bars[5].Length / 4;
        MoveTo(middle + 3000, bars, first);
        Assert.Equal(middle, first.Heard);

        first.Lose();
        Until(() => player.Numbers.Restarts == 1, "the new output");
        Assert.True(first.Closed);
        Assert.Equal(2 + without, outputs.Count);
        Assert.All(outputs.Skip(1).Take(without), o => Assert.True(o.Closed));
        Assert.Equal((5, true), (player.Now()!.Bar.Number, player.IsPlaying));

        var all = Joined(bars.Take(9));
        MoveTo(all.Length / 2, bars, Output, middle);
        Same(all.AsSpan(middle * 2), [.. Output.Got]);
        Assert.Equal((0, 1), (player.Numbers.Gaps, player.Numbers.Restarts));
    }

    [Fact]
    public void NoOutputAtAllIsSaid()
    {
        next.Enqueue(new(works: false));
        player.Play(new(Text));
        player.Finish();
        Assert.Equal("This PC has no sound output right now.", failed);
        Assert.False(player.IsPlaying);
        Assert.Null(player.Now());
    }

    [Fact]
    public void StoppingFadesOut()
    {
        Start(new(Text));
        Output.Move(1000);
        player.Stop();
        Assert.False(player.IsPlaying);
        Assert.Null(player.Now());
        player.Finish();
        Assert.Equal([1f, .9f, .8f, .7f, .6f, .5f, .4f, .3f, .2f, .1f, 0f], Output.Volumes.Select(v => MathF.Round(v, 3)));
        Assert.True(Output.Closed);
    }

    [Fact]
    public void NowMatchesTheClock()
    {
        var bars = Bars((Text, -1, 0, 12));
        Start(new(Text));
        MoveTo(bars.Take(3).Sum(b => b.Length / 2) + bars[3].Length / 4, bars, Output);
        var now = player.Now()!;
        Assert.Equal((3, 0, 0, 2, "a"), (now.Bar.Number, now.Bar.Place, now.Bar.Index, now.Bar.Bars, now.Bar.Name));
        Assert.InRange(now.Through, .49, .51);
        // half way through a bar of four steps, the third is lit
        var light = Assert.Single(now.Bar.Lights, l => l.From <= now.Through + .01 && now.Through + .01 < l.To);
        Assert.Equal("G4", Text.Substring(light.Range.Start, light.Range.Length));
        Assert.True(now.Bar.Peaks["piano"] > 0);
    }

    [Fact]
    public void ASilentPlayerHasNoVolume()
    {
        using var silent = new Player(() => { var output = new FakeOutput(); outputs.Add(output); return output; }, silent: true);
        silent.Play(new(Text));
        silent.Finish();
        Output.Move(1000);
        silent.Stop();
        silent.Finish();
        Assert.All(Output.Volumes, v => Assert.Equal(0, v));
        Assert.True(Output.Closed);
    }

    [Fact]
    public void FillingMakesNoGarbage()
    {
        Start(new(Text));
        var fill = Output;
        fill.Move(10);
        var some = new float[960];
        var before = GC.GetAllocatedBytesForCurrentThread();
        for (var i = 0; i < 10; i++) player.Fill(some);
        Assert.Equal(0, GC.GetAllocatedBytesForCurrentThread() - before);
    }

    [Fact]
    public void MusicDoesNotGoBackWhenNobodyAskedForTheTime()
    {
        const string slow = "tempo 60\npiano: C4 E4 G4 C5 | D4 F4 A4 D5";
        next.Enqueue(new() { Forgets = true });
        var bars = Bars((slow, -1, 0, 4));
        Start(new(slow));
        var first = Output;
        MoveTo(3 * 44100, bars, first); // in the middle of the first bar
        Thread.Sleep(200);
        first.Lose();
        Until(() => player.Numbers.Restarts == 1, "the new output");
        Output.Move(10000);
        Same(Joined(bars).AsSpan(2 * 3 * 44100, 20000), [.. Output.Got]);
    }

    [Fact]
    public void AnOldFailureDoesNotEndTheNewSong()
    {
        using var hold = new ManualResetEventSlim();
        var works = new Queue<bool>([false, true]);
        FakeOutput? last = null;
        using var two = new Player(() => { hold.Wait(); return last = new(works.Dequeue()); }, silent: false);
        two.Failed += why => failed = why;
        two.Play(new(Text));
        two.Play(new(Text));
        hold.Set();
        two.Finish();
        last!.Move(1000);
        Assert.True(two.IsPlaying);
        Assert.NotNull(two.Now());
        Assert.False(last.Closed);
        Assert.Null(failed);
    }

    [Fact]
    public void AfterTheEndNothingHappens()
    {
        player.Dispose();
        player.Play(new(Text));
        player.Change(new(Text));
        player.Stop();
        player.Finish();
        player.Dispose();
        Assert.False(player.IsPlaying);
        Assert.Empty(outputs);
    }
}
