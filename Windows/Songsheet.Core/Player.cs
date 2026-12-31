using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json;
using Microsoft.ClearScript;

namespace Songsheet.Core;

/// <summary>
/// Plays a song live. The engine makes bars a little ahead of the music, and a changed song joins in at the next bar that
/// is not made yet. When the sound output changes, playing goes on there from the same place.
/// </summary>
public sealed class Player : IDisposable
{
    public sealed record Song(string Text)
    {
        public Materials Materials { get; init; } = new();
        public int Version { get; init; }
        /// <summary>The one place of the play line that goes round and round.</summary>
        public int? Loop { get; init; }
    }

    /// <summary>Words that sound, and from when until when in their bar, from 0 to 1.</summary>
    public readonly record struct Light(TextRange Range, double From, double To);

    /// <summary>A bar that was handed to the sound system.</summary>
    public sealed record Bar
    {
        public required int Number { get; init; }
        /// <summary>When it sounds, counted in samples since playing began.</summary>
        public required long At { get; init; }
        public required int Frames { get; init; }
        /// <summary>Which version of the song it was made from.</summary>
        public required int Version { get; init; }
        public required int Section { get; init; }
        /// <summary>Its number in its part, and how many the part has.</summary>
        public required int Index { get; init; }
        public required int Bars { get; init; }
        public required int Place { get; init; }
        public required string Name { get; init; }
        public required IReadOnlyDictionary<string, double> Peaks { get; init; }
        public required IReadOnlyList<Light> Lights { get; init; }
    }

    /// <summary>What sounds now, and how far that bar is, from 0 to 1.</summary>
    public sealed record Moment(Bar Bar, double Through);

    /// <summary>How it went. LastGap is the bar that came too late. SlowestBar is in seconds, without the first, which nobody waits for in the middle of the music.</summary>
    public readonly record struct Counts(int Bars, int Gaps, int? LastGap, int Restarts, double SlowestBar);

    private sealed record Piece(Bar Bar, float[] Left, float[] Right)
    {
        public long End => Bar.At + Bar.Frames;
    }

    private const int Rate = Render.Rate;
    private readonly Func<ISoundOutput> outputs;
    private readonly bool silent;
    private readonly BlockingCollection<Action> asked = [];
    private readonly Thread maker;
    private readonly Lock gate = new();

    // these belong to the maker's thread
    private Script? script;
    private ScriptObject? live;
    private long origin, end; // where the output's own clock began, and where the ready sound ends
    private int count;
    private double slowest;
    private int mine; // the turn that is played
    private bool more; // notes of the coming bar to prepare
    private long retry;

    // these are read by the sound system, without any lock
    private volatile Piece[] ready = [];
    private long next; // the sample it asks for next
    private int asks;

    // these are read from anywhere, behind the lock
    private bool playing;
    private int turn; // counts how often Play was asked for
    private readonly List<Bar> heard = [];
    private ISoundOutput? output;
    private bool lost;
    private long still; // where the music stands while there is no output
    private Counts numbers;

    /// <summary>Called on the player's own thread when playing ends by itself.</summary>
    public event Action<string>? Failed;

    /// <summary>Called on the player's own thread with every bar it made. For tests.</summary>
    public event Action<Bar, float[], float[]>? Made;

    public Player(Func<ISoundOutput> outputs, bool silent)
    {
        (this.outputs, this.silent) = (outputs, silent);
        maker = new(Work) { IsBackground = true, Name = "Songsheet player", Priority = ThreadPriority.AboveNormal };
        maker.Start();
    }

    public bool IsPlaying { get { lock (gate) return playing; } }
    public Counts Numbers { get { lock (gate) return numbers; } }

    // from outside

    /// <summary>After Dispose nothing is done any more: a click can still be on its way.</summary>
    private bool Ask(Action job)
    {
        try { asked.Add(job); return true; }
        catch (InvalidOperationException) { return false; }
    }

    public void Play(Song song, int from = 0)
    {
        int now;
        lock (gate)
        {
            if (asked.IsAddingCompleted) return;
            now = ++turn;
            playing = true;
            heard.Clear();
            numbers = default;
        }
        Ask(() =>
        {
            mine = now;
            Shut();
            script = new Script(["tables", "reader", "instruments", "sound", "session"], "Studio");
            live = (ScriptObject)script.Call(script.Root, "Live")!;
            (origin, end, count, slowest, retry) = (0, 0, 0, .12, 0);
            Volatile.Write(ref next, 0);
            Give(song, from);
            Fill();
            if (!Open()) throw new SongError("This PC has no sound output right now.");
        });
    }

    /// <summary>Takes a changed song. With a jump it goes to that place in the play line at the next bar.</summary>
    public void Change(Song song, int? jump = null) => Ask(() => { if (live is not null) Give(song, jump); });

    public void Stop()
    {
        lock (gate)
        {
            playing = false;
            heard.Clear();
        }
        Ask(Shut);
    }

    /// <summary>Waits until everything asked for is done. For tests, and for quitting without a click.</summary>
    public void Finish()
    {
        using var done = new ManualResetEventSlim();
        if (Ask(done.Set)) done.Wait();
    }

    public void Dispose()
    {
        if (asked.IsAddingCompleted) return;
        Stop();
        lock (gate) asked.CompleteAdding();
        if (Thread.CurrentThread != maker) maker.Join();
    }

    /// <summary>What is heard now.</summary>
    public Moment? Now()
    {
        lock (gate)
        {
            if (!playing) return null;
            var sample = output is null ? still : origin + output.Heard;
            return heard.FindLast(b => b.At <= sample) is { } bar ? new(bar, Math.Min(1, (sample - bar.At) / (double)bar.Frames)) : null;
        }
    }

    // on the sound system's thread

    /// <summary>Copies from finished bars. It takes no lock and makes no garbage. What is not there is silence, and the clock goes on.</summary>
    internal void Fill(Span<float> leftRight)
    {
        var bars = ready;
        var at = Volatile.Read(ref next);
        var frames = leftRight.Length / 2;
        Volatile.Write(ref asks, frames);
        for (var done = 0; done < frames;)
        {
            Piece? now = null;
            var until = long.MaxValue;
            foreach (var bar in bars)
            {
                if (bar.End <= at) continue;
                if (bar.Bar.At <= at) now = bar; else until = bar.Bar.At;
                break;
            }
            var n = (int)Math.Min(frames - done, (now?.End ?? until) - at);
            var to = leftRight.Slice(2 * done, 2 * n);
            if (now is null) to.Clear();
            else
            {
                var from = (int)(at - now.Bar.At);
                ReadOnlySpan<float> left = now.Left.AsSpan(from, n), right = now.Right.AsSpan(from, n);
                for (var i = 0; i < left.Length; i++) (to[2 * i], to[2 * i + 1]) = (left[i], right[i]);
            }
            done += n;
            at += n;
        }
        Volatile.Write(ref next, at);
    }

    // on the maker's thread

    private void Work()
    {
        while (!asked.IsCompleted)
        {
            try
            {
                if (asked.TryTake(out var job, live is null ? Timeout.Infinite : 25)) job();
                if (live is not null) Tick();
            }
            catch (Exception e)
            {
                Shut();
                lock (gate)
                {
                    if (mine != turn) continue; // it was asked to play again meanwhile
                    playing = false;
                    heard.Clear();
                }
                Failed?.Invoke(e.Message);
            }
        }
    }

    private void Give(Song song, int? jump)
    {
        more = true;
        script!.Call(live!, "set", song.Text, song.Materials.Hand(script), song.Version, song.Loop ?? -1, jump ?? -1);
    }

    private double Ahead => (end - Volatile.Read(ref next)) / (double)Rate;

    private void Tick()
    {
        bool gone;
        lock (gate) gone = lost || output is null;
        if (gone)
        {
            Reopen();
            return;
        }
        Position(); // an output that goes away only knows what it said last
        Fill();
        if (Ahead <= .4) return;
        // the notes of the coming bar, one at a time, while there is nothing else to do
        for (var clock = Stopwatch.StartNew(); more && clock.ElapsedMilliseconds < 12;) more = script!.Call(live!, "prepare") is true;
    }

    /// <summary>Keeps enough sound ready, but no more: what is ready cannot be changed.</summary>
    private void Fill()
    {
        while (count == 0 || Ahead <= Math.Max(.4, slowest * 2.5 + .25))
        {
            var clock = Stopwatch.StartNew();
            more = true;
            if (script!.Call(live!, "next") is not ScriptObject made) return;
            using var _ = made;
            float[] left = script.Floats(made["L"]), right = script.Floats(made["R"]);
            var lights = script.Doubles(made["lights"]).Chunk(4).Select(l => new Light(new((int)l[0], (int)(l[1] - l[0])), l[2], l[3])).ToArray();
            var peaks = JsonSerializer.Deserialize<Dictionary<string, double>>((string)made["peaks"])!;
            int Number(string key) => Convert.ToInt32(made[key]);

            long asking = Volatile.Read(ref next), step = Math.Min(Volatile.Read(ref asks), 8820);
            var late = output is not null && end < asking + Math.Max(256, step);
            if (late) end = asking + Math.Max(4096, 2 * step); // the music has run out
            var bar = new Bar
            {
                Number = count, At = end, Frames = left.Length, Version = Number("id"), Section = Number("section"), Index = Number("bar"),
                Bars = Number("bars"), Place = Number("place"), Name = made["name"] as string ?? "", Peaks = peaks, Lights = lights,
            };
            var past = Math.Min(Position(), asking);
            Made?.Invoke(bar, left, right);
            ready = [.. ready.Where(p => p.End > past), new(bar, left, right)];
            count++;
            end += left.Length;
            var took = clock.Elapsed.TotalSeconds;
            slowest = Math.Max(took, slowest * .85);
            lock (gate)
            {
                heard.Add(bar);
                if (heard.Count > 48) heard.RemoveAt(0);
                numbers = numbers with
                {
                    Bars = count, Gaps = numbers.Gaps + (late ? 1 : 0), LastGap = late ? bar.Number : numbers.LastGap,
                    SlowestBar = count > 1 ? Math.Max(numbers.SlowestBar, took) : 0,
                };
            }
        }
    }

    private long Position() { lock (gate) return output is null ? still : origin + output.Heard; }

    /// <summary>Starts the sound system on whatever output the PC uses now. It goes on from the origin.</summary>
    private bool Open()
    {
        var output = outputs();
        output.Volume = silent ? 0 : 1;
        output.Lost += () => { lock (gate) if (this.output == output || this.output is null) lost = true; };
        Volatile.Write(ref next, origin);
        lock (gate) (lost, still) = (false, origin);
        if (!output.Open(Fill))
        {
            output.Dispose();
            return false;
        }
        lock (gate) this.output = output;
        return true;
    }

    /// <summary>Other headphones, a screen with speakers, or none for a while.</summary>
    private void Reopen()
    {
        if (output is not null)
        {
            origin = Math.Min(Position(), Volatile.Read(ref next));
            Close();
        }
        else if (Stopwatch.GetElapsedTime(retry).TotalSeconds < .4) return;
        retry = Stopwatch.GetTimestamp();
        if (Open()) lock (gate) numbers = numbers with { Restarts = numbers.Restarts + 1 };
    }

    private void Close()
    {
        ISoundOutput? old;
        lock (gate) (old, output, still) = (output, null, origin);
        old?.Close();
        old?.Dispose();
    }

    /// <summary>Ends everything, softly, so that there is no click.</summary>
    private void Shut()
    {
        if (output is { } sounding && !silent && !lost)
        {
            var clock = Stopwatch.StartNew();
            for (var step = 9; step >= 0; step--)
            {
                sounding.Volume = step / 10f;
                while (clock.Elapsed.TotalMilliseconds < 7 * (10 - step)) Thread.Yield(); // Windows sleeps no shorter than 15 ms
            }
            Thread.Sleep(15);
        }
        Close();
        script?.Dispose();
        (script, live, ready) = (null, null, []);
    }
}
