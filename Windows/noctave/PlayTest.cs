using System.Collections.Concurrent;
using System.Diagnostics;
using Songsheet.Core;

/// <summary>
/// noctave playtest song.song [seconds]: plays a song at volume 0 through the real sound system, and compares what the sound
/// system was given with what the engine made, sample by sample. Without seconds it plays from start to end.
/// </summary>
internal static class PlayTest
{
    /// <summary>An output that writes down what goes through it.</summary>
    private sealed class Tape(ISoundOutput output, float[] tape) : ISoundOutput
    {
        private long at;
        public long At => Volatile.Read(ref at);
        public long Heard => output.Heard;
        public float Volume { set => output.Volume = value; }
        public event Action? Lost { add => output.Lost += value; remove => output.Lost -= value; }
        public bool Open(FillSound fill) => output.Open(sound =>
        {
            fill(sound);
            var n = (int)Math.Min(sound.Length, tape.Length - at);
            sound[..n].CopyTo(tape.AsSpan((int)at));
            Volatile.Write(ref at, at + n);
        });
        public void Close() => output.Close();
        public void Dispose() => output.Dispose();
    }

    public static (bool Good, string Said) Run(string text, Materials materials, double seconds, Func<ISoundOutput> outputs)
    {
        var tape = new float[(int)(seconds * Render.Rate) * 2];
        ConcurrentQueue<(long At, float[] Left, float[] Right)> made = [];
        Tape? first = null;
        string? failed = null;
        long wrong = 0, compared = 0, back = 0, last = 0;
        double start = 0;

        void Compare(long until)
        {
            while (made.TryPeek(out var bar) && bar.At + bar.Left.Length <= until)
            {
                made.TryDequeue(out _);
                for (var i = 0; i < bar.Left.Length; i++)
                    if (tape[2 * (bar.At + i)] != bar.Left[i] || tape[2 * (bar.At + i) + 1] != bar.Right[i]) wrong++;
                compared += bar.Left.Length;
            }
        }

        using var player = new Player(() => { var tape_ = new Tape(outputs(), tape); first ??= tape_; return tape_; }, silent: true);
        player.Failed += why => failed = why;
        player.Made += (bar, left, right) => made.Enqueue((bar.At, left, right));
        var clock = Stopwatch.StartNew();
        player.Play(new(text) { Materials = materials });
        while (failed is null && clock.Elapsed.TotalSeconds < seconds + 10)
        {
            Thread.Sleep(5);
            var heard = first?.Heard ?? 0;
            if (heard < last) back++;
            last = heard;
            if (start == 0 && heard > 0) start = clock.Elapsed.TotalSeconds;
            Compare((first?.At ?? 0) / 2);
            if (last >= tape.Length / 2) break;
        }
        var numbers = player.Numbers;
        player.Stop();
        player.Finish();
        var good = failed is null && numbers is { Gaps: 0, Restarts: 0 } && wrong == 0 && back == 0 && last >= tape.Length / 2;
        return (good, FormattableString.Invariant($"{(good ? "ok  " : "FAIL")} first sound {start * 1000:F0} ms, {numbers.Bars} bars, gaps {numbers.Gaps}{(numbers.LastGap is { } gap ? $" (bar {gap + 1})" : "")}, restarts {numbers.Restarts}, slowest bar {numbers.SlowestBar * 1000:F0} ms, {last / (double)Render.Rate:F1} of {seconds:F1} s heard, {compared / Render.Rate} s compared, {wrong} samples differ, clock went back {back} times{(failed is null ? "" : ": " + failed)}"));
    }
}
