using System.Numerics;

namespace Songsheet.Core;

/// <summary>Loudness as broadcasters measure it (ITU-R BS.1770), kept in slices of a tenth of a second so that any stretch can be asked for.</summary>
internal sealed class LoudnessMeter
{
    public const int Slice = 4410;

    private struct Biquad(double b0, double b1, double b2, double a1, double a2)
    {
        private double z1, z2;
        public double Run(double x)
        {
            var y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            return y;
        }
    }

    private Biquad leftShelf, rightShelf, leftPass, rightPass;
    private readonly List<double> slices = [];
    private double energy;
    private int inSlice;

    public LoudnessMeter()
    {
        // the two filters of the standard, worked out for 44100 samples a second
        double k = Math.Tan(Math.PI * 1681.974450955533 / Render.Rate), q = 0.7071752369554196;
        double high = Math.Pow(10, 3.999843853973347 / 20), mid = Math.Pow(high, 0.4996667741545416), a0 = 1 + k / q + k * k;
        leftShelf = rightShelf = new((high + mid * k / q + k * k) / a0, 2 * (k * k - high) / a0, (high - mid * k / q + k * k) / a0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0);
        k = Math.Tan(Math.PI * 38.13547087602444 / Render.Rate);
        q = 0.5003270373238773;
        a0 = 1 + k / q + k * k;
        leftPass = rightPass = new(1, -2, 1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0);
    }

    public void Add(float[] left, float[] right)
    {
        for (var i = 0; i < left.Length; i++)
        {
            double l = leftPass.Run(leftShelf.Run(left[i])), r = rightPass.Run(rightShelf.Run(right[i]));
            energy += l * l + r * r;
            if (++inSlice < Slice) continue;
            slices.Add(energy / Slice);
            (energy, inSlice) = (0, 0);
        }
    }

    /// <summary>LUFS of a stretch of slices, or null if it is silent. Quiet moments do not count, as the standard says.</summary>
    public double? Loudness(int from = 0, int to = int.MaxValue)
    {
        to = Math.Min(to, slices.Count);
        from = Math.Min(from, to);
        var part = slices[from..to];
        double[] blocks = part.Count < 4 ? [part.Sum() / Math.Max(1, part.Count)] : [.. Enumerable.Range(0, part.Count - 3).Select(i => (part[i] + part[i + 1] + part[i + 2] + part[i + 3]) / 4)];
        static double Level(double x) => -0.691 + 10 * Math.Log10(Math.Max(x, 1e-12));
        blocks = [.. blocks.Where(x => Level(x) > -70)];
        if (blocks.Length == 0) return null;
        var gate = Level(blocks.Average()) - 10;
        blocks = [.. blocks.Where(x => Level(x) > gate)];
        return blocks.Length == 0 ? null : Level(blocks.Average());
    }
}

/// <summary>The highest place of a sound, also between two samples.</summary>
internal static class TruePeak
{
    public const int Reach = 48;

    /// <summary>The seven places between two samples: windowed sincs that are 48 samples long.</summary>
    private static readonly float[][] between = [.. Enumerable.Range(1, 7).Select(step => Enumerable.Range(0, Reach).Select(n =>
    {
        double turn = Math.PI * (n - Reach / 2 + 1 - step / 8.0);
        return (float)(Math.Sin(turn) / turn * (0.42 + 0.5 * Math.Cos(turn * 2 / (Reach + 1)) + 0.08 * Math.Cos(turn * 4 / (Reach + 1))));
    }).ToArray())];

    public static double Of(ReadOnlySpan<float> sound)
    {
        if (sound.Length <= Reach) return 0;
        var top = 0f;
        foreach (var x in sound) top = Math.Max(top, Math.Abs(x));
        for (var i = 0; i + Reach <= sound.Length; i++)
            foreach (var taps in between)
            {
                var sum = Vector<float>.Zero;
                for (var k = 0; k < Reach; k += Vector<float>.Count) sum += new Vector<float>(sound[(i + k)..]) * new Vector<float>(taps, k);
                top = Math.Max(top, Math.Abs(Vector.Sum(sum)));
            }
        return top;
    }
}
