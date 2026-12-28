using System.Buffers.Binary;
using NAudio.Wave;

namespace Songsheet.Core.Tests;

/// <summary>Sound files for tests, and simple ways to look at sound.</summary>
internal static class Sounds
{
    public static float[] Tone(double hertz, int rate, double seconds, double level = 0.5) =>
        [.. Enumerable.Range(0, (int)(rate * seconds)).Select(i => (float)(level * Math.Sin(2 * Math.PI * hertz * i / rate)))];

    public static void Wav(string path, int rate, params float[][] sides)
    {
        using var file = new WaveFileWriter(path, new WaveFormat(rate, 16, sides.Length));
        for (var i = 0; i < sides[0].Length; i++)
            foreach (var side in sides) file.WriteSample(side[i]);
    }

    /// <summary>AIFF is big-endian; its rate is an 80-bit number.</summary>
    public static void Aiff(string path, int rate, short[] samples)
    {
        var data = new byte[54 + samples.Length * 2];
        var s = data.AsSpan();
        "FORM"u8.CopyTo(s); BinaryPrimitives.WriteInt32BigEndian(s[4..], data.Length - 8); "AIFFCOMM"u8.CopyTo(s[8..]);
        BinaryPrimitives.WriteInt32BigEndian(s[16..], 18); BinaryPrimitives.WriteInt16BigEndian(s[20..], 1);
        BinaryPrimitives.WriteInt32BigEndian(s[22..], samples.Length); BinaryPrimitives.WriteInt16BigEndian(s[26..], 16);
        var power = (int)Math.Floor(Math.Log2(rate));
        BinaryPrimitives.WriteInt16BigEndian(s[28..], (short)(16383 + power));
        BinaryPrimitives.WriteUInt64BigEndian(s[30..], (ulong)rate << (63 - power));
        "SSND"u8.CopyTo(s[38..]); BinaryPrimitives.WriteInt32BigEndian(s[42..], samples.Length * 2 + 8);
        for (var i = 0; i < samples.Length; i++) BinaryPrimitives.WriteInt16BigEndian(s[(54 + 2 * i)..], samples[i]);
        File.WriteAllBytes(path, data);
    }

    /// <summary>The pitch near a guess, from the phase of one sine in two windows.</summary>
    public static double Hertz(float[] x, double guess, int from = 4410, int long_ = 17640)
    {
        var f = guess;
        for (var round = 0; round < 4; round++)
        {
            double n = long_ / 2, w = 2 * Math.PI * f / 44100;
            double Phase(int s)
            {
                double re = 0, im = 0;
                for (var i = 0; i < n; i++)
                {
                    var v = x[s + i] * (0.5 - 0.5 * Math.Cos(2 * Math.PI * i / n));
                    re += v * Math.Cos(w * (s + i)); im -= v * Math.Sin(w * (s + i));
                }
                return Math.Atan2(im, re);
            }
            var d = Phase(from + (int)n) - Phase(from);
            d -= 2 * Math.PI * Math.Round(d / (2 * Math.PI));
            f += d / n * 44100 / (2 * Math.PI);
        }
        return f;
    }
}
