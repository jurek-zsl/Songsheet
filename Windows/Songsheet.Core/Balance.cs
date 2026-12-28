using System.Numerics;

namespace Songsheet.Core;

/// <summary>How the sound is spread from deep to bright, and from side to side.</summary>
internal sealed class Balance
{
    private const int Size = 4096;
    private static readonly string[] names = ["below_60", "60_to_250", "250_to_2000", "2000_to_8000", "above_8000"];
    private static readonly double[] edges = [60, 250, 2000, 8000];
    private static readonly float[] window = [.. Enumerable.Range(0, Size).Select(i => (float)(0.5 - 0.5 * Math.Cos(2 * Math.PI * i / Size)))];
    private static readonly Complex[] turns = [.. Enumerable.Range(0, Size / 2).Select(i => Complex.FromPolarCoordinates(1, -2 * Math.PI * i / Size))];

    private readonly Complex[] block = new Complex[Size];
    private readonly double[] bands = new double[names.Length];
    private int waiting;
    private double mid, side;

    public void Add(float[] left, float[] right)
    {
        for (var i = 0; i < left.Length; i++)
        {
            float m = (left[i] + right[i]) / 2, s = (left[i] - right[i]) / 2;
            mid += m * m;
            side += s * s;
            block[waiting] = m * window[waiting];
            if (++waiting < Size) continue;
            Look();
            waiting = 0;
        }
    }

    private void Look()
    {
        Transform(block);
        for (var i = 1; i < Size / 2; i++)
        {
            var hertz = (double)i * Render.Rate / Size;
            bands[edges.Count(e => hertz >= e)] += block[i].Real * block[i].Real + block[i].Imaginary * block[i].Imaginary;
        }
    }

    /// <summary>A Fourier transform in place.</summary>
    private static void Transform(Complex[] x)
    {
        for (int i = 1, j = 0; i < x.Length; i++)
        {
            var bit = x.Length >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) (x[i], x[j]) = (x[j], x[i]);
        }
        for (var half = 1; half < x.Length; half *= 2)
            for (var start = 0; start < x.Length; start += 2 * half)
                for (var k = 0; k < half; k++)
                {
                    Complex a = x[start + k], b = x[start + k + half] * turns[k * (x.Length / 2 / half)];
                    (x[start + k], x[start + k + half]) = (a + b, a - b);
                }
    }

    public IReadOnlyDictionary<string, double> Shares
    {
        get
        {
            var all = bands.Sum();
            return all > 0 ? names.Zip(bands).ToDictionary(p => p.First, p => Measurements.Rounded(100 * p.Second / all)) : [];
        }
    }

    public double Width => mid > 0 ? Measurements.Rounded(Math.Sqrt(side / mid), 2) : 0;
}
