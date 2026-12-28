namespace Songsheet.Core;

/// <summary>Changes how many numbers a second a sound has. A windowed sinc without any delay, so a sound begins exactly where it began.</summary>
internal static class Resample
{
    private const int Side = 32, Steps = 512;

    public static float[] To44100(float[] sound, int rate)
    {
        if (rate == 44100 || sound.Length == 0) return sound;
        double by = rate / 44100.0, cut = Math.Min(1, 1 / by) * 0.97, reach = Side / Math.Min(1, 1 / by);
        var table = new double[(int)(reach * Steps) + 2];
        for (var i = 0; i < table.Length; i++)
        {
            double x = (double)i / Steps, turn = Math.PI * x / reach;
            if (x < reach) table[i] = (x == 0 ? 1 : Math.Sin(Math.PI * cut * x) / (Math.PI * cut * x)) * cut * (0.42 + 0.5 * Math.Cos(turn) + 0.08 * Math.Cos(2 * turn));
        }
        var made = new float[(int)Math.Round(sound.Length / by)];
        Parallel.For(0, (made.Length + 65535) / 65536, block =>
        {
            for (var n = block * 65536; n < Math.Min(made.Length, (block + 1) * 65536); n++)
            {
                double at = n * by, sum = 0;
                for (int k = Math.Max(0, (int)Math.Ceiling(at - reach)), last = Math.Min(sound.Length - 1, (int)(at + reach)); k <= last; k++)
                {
                    var place = Math.Abs(at - k) * Steps;
                    var i = (int)place;
                    sum += sound[k] * (table[i] + (table[i + 1] - table[i]) * (place - i));
                }
                made[n] = (float)sum;
            }
        });
        return made;
    }
}
