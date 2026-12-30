using System.Runtime.InteropServices;
using NAudio.MediaFoundation;
using NAudio.Wave;
using Songsheet.Core;

namespace Songsheet.Windows;

/// <summary>Sound files with the help of Windows: also mp3, m4a and whatever else it can play, and saving m4a.</summary>
public sealed class MediaFiles : PlainFiles
{
    protected override WaveStream Open(string path)
    {
        if (Path.GetExtension(path).ToLowerInvariant() is ".aif" or ".aiff" or ".aifc") return base.Open(path);
        if (Path.GetExtension(path).Equals(".wav", StringComparison.OrdinalIgnoreCase))
        {
            var plain = base.Open(path);
            if (plain.WaveFormat.Encoding is WaveFormatEncoding.Pcm or WaveFormatEncoding.IeeeFloat or WaveFormatEncoding.Extensible) return plain;
            plain.Dispose(); // a compressed one
        }
        MediaFoundationApi.Startup();
        return new MediaFoundationReader(path);
    }

    /// <summary>Bits a second.</summary>
    public static int BestRate => MediaFoundationEncoder.GetEncodeBitrates(AudioSubtypes.MFAudioFormat_AAC, Render.Rate, 2).Max();

    public override void SaveM4a(string path, IEnumerable<(float[] Left, float[] Right)> bars)
    {
        try
        {
            MediaFoundationApi.Startup();
            using var source = new Song(bars);
            MediaFoundationEncoder.EncodeToAac(source, path, BestRate);
        }
        catch (DllNotFoundException e) { throw new SongError("This Windows cannot make m4a files without its Media Feature Pack. A wav file can be made.", e); }
        catch (COMException e) { throw new IOException(e.Message, e.HResult); } // the number says if the disk is full
    }

    /// <summary>The bars one after another, in sixteen bits, which is all the encoder takes.</summary>
    private sealed class Song(IEnumerable<(float[] Left, float[] Right)> bars) : IWaveProvider, IDisposable
    {
        private readonly IEnumerator<(float[] Left, float[] Right)> bars = bars.GetEnumerator();
        private int at;
        private bool any;

        public WaveFormat WaveFormat { get; } = new(Render.Rate, 16, 2);

        public int Read(Span<byte> buffer)
        {
            var to = MemoryMarshal.Cast<byte, short>(buffer);
            var done = 0;
            while (done + 1 < to.Length)
            {
                if (!any || at == bars.Current.Left.Length)
                {
                    (any, at) = (bars.MoveNext(), 0);
                    if (!any) break;
                    continue;
                }
                to[done++] = WavWriter.Sixteen(bars.Current.Left[at]);
                to[done++] = WavWriter.Sixteen(bars.Current.Right[at++]);
            }
            return done * 2;
        }

        public void Dispose() => bars.Dispose();
    }
}
