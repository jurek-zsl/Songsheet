using NAudio.Wave;

namespace Songsheet.Core;

/// <summary>What the system can do with sound files.</summary>
public interface ISoundFiles
{
    /// <summary>The whole file, at 44100, two sides.</summary>
    Wave Read(string path);
    /// <summary>How many numbers a second the file has.</summary>
    double RateOf(string path);
    void SaveM4a(string path, IEnumerable<(float[] Left, float[] Right)> bars);
}

/// <summary>Sound files without help from the system: wav and AIFF.</summary>
public class PlainFiles : ISoundFiles
{
    public const double Longest = 600;
    // what a file says about itself is not to be believed: memory and time grow with these
    private const int MostRate = 768000, MostSides = 32;
    private const long MostFrames = 600L * 192000;

    public virtual void SaveM4a(string path, IEnumerable<(float[] Left, float[] Right)> bars) => throw new SongError("m4a files can only be made on Windows.");

    public double RateOf(string path)
    {
        try { using var file = Open(path); return Math.Max(1000, file.WaveFormat.SampleRate); }
        catch (Exception e) when (e is not OutOfMemoryException) { return 44100; }
    }

    protected virtual WaveStream Open(string path) =>
        Path.GetExtension(path).ToLowerInvariant() is ".aif" or ".aiff" or ".aifc" ? Aiff(path) : new WaveFileReader(path);

    /// <summary>NAudio leaves a file open that is no AIFF, so the first look goes through a stream that is closed here.</summary>
    private static AiffFileReader Aiff(string path)
    {
        using (var look = File.OpenRead(path)) new AiffFileReader(look).Dispose();
        return new(path);
    }

    /// <summary>Through sixteen bits, as on the Mac, so that songs with recordings sound the same.</summary>
    public Wave Read(string path)
    {
        List<float> left = [], right = [];
        int rate;
        try
        {
            using var file = Open(path);
            rate = file.WaveFormat.SampleRate;
            var sides = file.WaveFormat.Channels;
            if (rate is < 1 or > MostRate || sides is < 1 or > MostSides) throw new SongError("this kind of sound file cannot be used.");
            var sound = file.ToSampleProvider();
            var chunk = new float[32768 * sides];
            for (int got; (got = sound.Read(chunk)) > 0;)
            {
                for (var i = 0; i + sides <= got; i += sides) { left.Add(Sane(chunk[i])); right.Add(Sane(chunk[sides > 1 ? i + 1 : i])); }
                if (left.Count > Math.Min(Longest * rate, MostFrames)) throw new SongError("sound files can be ten minutes long at most.");
            }
        }
        catch (Exception e) when (e is not (SongError or OutOfMemoryException)) { throw new SongError("this is not a sound file Windows can read.", e); }
        if (left.Count == 0) throw new SongError("this sound file is empty.");
        return new(Sixteen(Resample.To44100([.. left], rate)), Sixteen(Resample.To44100([.. right], rate)));
    }

    /// <summary>One number that is none would spread through every filter, and silence the rest of the song.</summary>
    private static float Sane(float number) => float.IsFinite(number) ? number : 0;

    private static float[] Sixteen(float[] side)
    {
        var made = new float[side.Length];
        for (var i = 0; i < side.Length; i++) made[i] = Math.Clamp(MathF.Round(side[i] * 32768), -32768, 32767) / 32768;
        return made;
    }
}
