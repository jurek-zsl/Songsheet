using System.Runtime;
using System.Runtime.InteropServices;
using NAudio.Wave;
using Songsheet.Core;

namespace Songsheet.Windows;

/// <summary>
/// The sound output that the PC uses now. When another one is chosen in Windows, Windows itself moves the sound there.
/// Lost comes only when that did not work, as when the last output is gone.
/// </summary>
public sealed class WasapiOutput : ISoundOutput
{
    private sealed class Source(WasapiOutput output, FillSound fill) : IWaveProvider
    {
        public WaveFormat WaveFormat { get; } = WaveFormat.CreateIeeeFloatWaveFormat(Render.Rate, 2);

        public int Read(Span<byte> buffer)
        {
            fill(MemoryMarshal.Cast<byte, float>(buffer));
            if (output.volume == 0) buffer.Clear(); // silent from the first sample
            Interlocked.Add(ref output.given, buffer.Length / Frame);
            return buffer.Length;
        }
    }

    private const int Frame = 8; // bytes: two sides, 32 bits each
    private readonly Lock gate = new();
    private WasapiPlayer? player;
    private volatile bool closed;
    private volatile float volume = 1;
    private long given, heard, clock, shift;

    public event Action? Lost;

    public bool Open(FillSound fill)
    {
        GCSettings.LatencyMode = GCLatencyMode.SustainedLowLatency;
        WasapiPlayer? made = null;
        try
        {
            made = new WasapiPlayerBuilder().WithDefaultDeviceStreamRouting().WithSharedMode().WithEventSync().WithMmcssThreadPriority("Pro Audio").BuildAsync().GetAwaiter().GetResult();
            made.PlaybackStopped += (_, _) => { if (!closed) Lost?.Invoke(); };
            made.Init(new Source(this, fill));
            Set(made, volume);
            lock (gate) player = made;
            made.Play();
            return true;
        }
        catch (Exception e) when (e is not OutOfMemoryException) // no output, or one that went away just now
        {
            closed = true;
            lock (gate) player = null;
            made?.Dispose();
            return false;
        }
    }

    public long Heard
    {
        get
        {
            lock (gate)
            {
                try
                {
                    if (player is { PlaybackState: PlaybackState.Playing })
                    {
                        var now = player.GetPosition() / player.OutputWaveFormat.BlockAlign;
                        if (now < clock) shift += clock - now; // the clock of another output began again
                        clock = now;
                        heard = Math.Max(heard, Math.Min(now + shift, Interlocked.Read(ref given)));
                    }
                }
                catch (Exception e) when (e is COMException or InvalidOperationException or NullReferenceException) { } // it is going away; Lost comes
                return heard;
            }
        }
    }

    /// <summary>The volume of this sound alone. The one in the Windows volume mixer is the user's, and Windows remembers it.</summary>
    public float Volume
    {
        set
        {
            volume = value;
            lock (gate)
            {
                if (player is null) return;
                try { Set(player, value); }
                catch (Exception e) when (e is COMException or InvalidOperationException) { } // it is going away
            }
        }
    }

    private static void Set(WasapiPlayer player, float volume)
    {
        var sides = player.StreamVolume;
        for (var side = 0; side < sides.ChannelCount; side++) sides.SetChannelVolume(side, volume);
    }

    public void Close()
    {
        closed = true;
        _ = Heard; // the last look
        WasapiPlayer? old;
        lock (gate) (old, player) = (player, null);
        old?.Dispose(); // waits for the sound system's thread, so never behind the lock
    }

    public void Dispose() => Close();
}
