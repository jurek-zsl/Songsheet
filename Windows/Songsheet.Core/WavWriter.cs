using System.Buffers.Binary;
using System.Runtime.InteropServices;

namespace Songsheet.Core;

/// <summary>Writes a wav file piece by piece, sixteen bits, two sides. Without <see cref="Finish"/> it stays a file that says it is empty.</summary>
public sealed class WavWriter : IDisposable
{
    private const int HeadSize = 44;
    private readonly FileStream file;

    public long Frames { get; private set; }

    public WavWriter(string path)
    {
        file = new(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1 << 16);
        file.Write(Head(0));
    }

    /// <summary>Rounds exactly as the JavaScript engine does.</summary>
    private static short Sixteen(float x) => (short)Math.Floor((double)Math.Clamp(x, -1f, 1f) * 32767 + 0.5);

    public void Add(float[] left, float[] right)
    {
        var both = new short[left.Length * 2];
        for (var i = 0; i < left.Length; i++) (both[2 * i], both[2 * i + 1]) = (Sixteen(left[i]), Sixteen(right[i]));
        file.Write(MemoryMarshal.AsBytes(both.AsSpan()));
        Frames += left.Length;
    }

    public void Silence(long until)
    {
        var nothing = new byte[(int)Math.Clamp((until - Frames) * 4, 0, 1 << 20)];
        while (Frames < until)
        {
            var n = Math.Min(until - Frames, nothing.Length / 4);
            file.Write(nothing, 0, (int)n * 4);
            Frames += n;
        }
    }

    public void Finish()
    {
        if (Frames * 4 >= uint.MaxValue - 64) throw new SongError("This song is too long for a wav file.");
        file.Position = 0;
        file.Write(Head((uint)(Frames * 4)));
        file.Flush(flushToDisk: true);
        // a file that did not fit on the disk must never look finished
        if (file.Length != HeadSize + Frames * 4) throw new SongError(FileWork.Full);
    }

    public void Dispose() => file.Dispose();

    private static byte[] Head(uint size)
    {
        var head = new byte[HeadSize];
        var h = head.AsSpan();
        "RIFF"u8.CopyTo(h);
        BinaryPrimitives.WriteUInt32LittleEndian(h[4..], 36 + size);
        "WAVEfmt "u8.CopyTo(h[8..]);
        BinaryPrimitives.WriteUInt32LittleEndian(h[16..], 16);
        BinaryPrimitives.WriteUInt16LittleEndian(h[20..], 1);
        BinaryPrimitives.WriteUInt16LittleEndian(h[22..], 2);
        BinaryPrimitives.WriteUInt32LittleEndian(h[24..], Render.Rate);
        BinaryPrimitives.WriteUInt32LittleEndian(h[28..], Render.Rate * 4);
        BinaryPrimitives.WriteUInt16LittleEndian(h[32..], 4);
        BinaryPrimitives.WriteUInt16LittleEndian(h[34..], 16);
        "data"u8.CopyTo(h[36..]);
        BinaryPrimitives.WriteUInt32LittleEndian(h[40..], size);
        return head;
    }
}
