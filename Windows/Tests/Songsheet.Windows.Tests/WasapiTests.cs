using System.Diagnostics;

namespace Songsheet.Windows.Tests;

/// <summary>These need a sound output, and make no sound.</summary>
[Trait("Needs", "Device")]
public class WasapiTests
{
    [Fact]
    public void TheClockRuns()
    {
        using var output = Only.Windows(() => new WasapiOutput());
        var lost = 0;
        long asked = 0;
        output.Lost += () => lost++;
        output.Volume = 0;
        Assert.True(output.Open(sound => { sound.Fill(.5f); Interlocked.Add(ref asked, sound.Length / 2); }), "This PC has no sound output right now.");
        for (var wait = Stopwatch.StartNew(); output.Heard == 0; Thread.Sleep(1)) Assert.True(wait.Elapsed.TotalSeconds < 5, "the clock stands still");
        long first = output.Heard, before = first;
        for (var clock = Stopwatch.StartNew(); clock.Elapsed.TotalSeconds < 2; Thread.Sleep(5))
        {
            var now = output.Heard;
            Assert.InRange(now, before, Interlocked.Read(ref asked));
            before = now;
        }
        Assert.InRange(output.Heard - first, 88200 - 4410, 88200 + 4410);
        output.Close();
        var end = output.Heard;
        Thread.Sleep(50);
        Assert.Equal((end, 0), (output.Heard, lost)); // it stays, and closing is no loss
    }

    [Fact]
    public void ItCanBeOpenedAgainAndAgain()
    {
        for (var i = 0; i < 5; i++)
        {
            using var output = Only.Windows(() => new WasapiOutput());
            output.Volume = 0;
            Assert.True(output.Open(sound => sound.Clear()));
        }
    }
}
