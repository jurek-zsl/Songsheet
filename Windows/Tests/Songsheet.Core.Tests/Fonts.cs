using System.Buffers.Binary;
using System.Text;

namespace Songsheet.Core.Tests;

/// <summary>A small SoundFont, laid out as the one in Tests/js/banks.js.</summary>
internal static class Fonts
{
    public const int Length = 2205, Root = 67, Off = -35; // 400 Hz is a little above G4

    private static byte[] Join(params byte[][] parts) => [.. parts.SelectMany(p => p)];
    private static byte[] Shorts(params int[] v)
    {
        var made = new byte[v.Length * 2];
        for (var i = 0; i < v.Length; i++) BinaryPrimitives.WriteUInt16LittleEndian(made.AsSpan(i * 2), (ushort)v[i]);
        return made;
    }
    private static byte[] Longs(params int[] v)
    {
        var made = new byte[v.Length * 4];
        for (var i = 0; i < v.Length; i++) BinaryPrimitives.WriteInt32LittleEndian(made.AsSpan(i * 4), v[i]);
        return made;
    }
    private static byte[] Chunk(string id, params byte[][] body)
    {
        var all = Join(body);
        return Join(Encoding.Latin1.GetBytes(id), Longs(all.Length), all, new byte[all.Length % 2]);
    }
    private static byte[] List(string id, params byte[][] parts) => Chunk("LIST", [Encoding.Latin1.GetBytes(id), .. parts]);
    private static byte[] Name(string s) => Encoding.Latin1.GetBytes(s.PadRight(20, '\0'));
    private static byte[] Tone(double hertz) => Shorts([.. Sounds.Tone(hertz, 44100, Length / 44100.0).Select(x => (int)Math.Round(x * 32767))]);
    private static byte[] Recording(string name, int at) =>
        Join(Name(name), Longs(at, at + Length, at, at + Length, 44100), [Root, unchecked((byte)Off)], Shorts(0, 1));

    public static byte[] Make()
    {
        var gap = new byte[92];
        int[] gens =
        [
            44, 90 << 8, 54, 1, 38, -2400, 53, 0, // soft
            44, 91 | 127 << 8, 54, 1, 53, 1, // hard
            43, 72 | 72 << 8, 53, 0, // the second instrument: no loop, only one C
            0, 0,
        ];
        return Chunk("RIFF", "sfbk"u8.ToArray(),
            List("INFO", Chunk("ifil", Shorts(2, 1))),
            List("sdta", Chunk("smpl", Tone(400), gap, Tone(800), gap)),
            List("pdta",
                Chunk("phdr", Name("Tone"), Shorts(0, 0, 0), Longs(0, 0, 0), Name("Short One"), Shorts(7, 0, 1), Longs(0, 0, 0), Name("EOP"), Shorts(0, 0, 2), Longs(0, 0, 0)),
                Chunk("pbag", Shorts(0, 0, 1, 0, 2, 0)), Chunk("pmod", new byte[10]), Chunk("pgen", Shorts(41, 0, 41, 1, 0, 0)),
                Chunk("inst", Name("Tone"), Shorts(0), Name("Short"), Shorts(2), Name("EOI"), Shorts(3)),
                Chunk("ibag", Shorts(0, 0, 4, 0, 7, 0, 9, 0)), Chunk("imod", new byte[10]), Chunk("igen", Shorts(gens)),
                Chunk("shdr", Recording("soft", 0), Recording("hard", Length + 46), Name("EOS"), Longs(0, 0, 0, 0, 0), new byte[6])));
    }
}
