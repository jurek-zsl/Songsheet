using System.Text.RegularExpressions;

namespace Songsheet.Core;

/// <summary>One recording of a SoundFont or SFZ instrument, and which notes it is for.</summary>
public record struct Zone()
{
    /// <summary>Notes.</summary>
    public int Low = 0, High = 127;
    /// <summary>How hard they are played, 1 to 127.</summary>
    public int Soft = 1, Loud = 127;
    /// <summary>The note that was recorded.</summary>
    public int Root = 60;
    /// <summary>How far the recording is off in cents, and how many cents one key is (0: always the same pitch).</summary>
    public double Cents = 0, Track = 100;
    public double Gain = 1, Pan = 0;
    /// <summary>Seconds.</summary>
    public double Hold = 0, Attack = 0, Decay = 0, Release = 0.05;
    /// <summary>How loud it stays, from 0 to 1.</summary>
    public double Sustain = 1;
    /// <summary>The part from Start to End goes round while the note is held: 0 never, 1 always, 2 only while it is held.</summary>
    public int Loop = 0, Start = 0, End = 0;
    public double Rate = 44100;
    /// <summary>Which recordings of the bank these are.</summary>
    public int Left = 0, Right = 0;
}

/// <summary>An instrument made of many recordings, from a file of the user's.</summary>
public sealed partial record SoundBank(IReadOnlyList<Zone> Zones, IReadOnlyList<float[]> Recordings, string Name)
{
    /// <summary>About nine minutes of sound for one instrument, all recordings together.</summary>
    internal const int Most = 24_000_000;
    internal const string TooLarge = "this instrument is too large: its recordings are longer than nine minutes together.";

    [GeneratedRegex(@"^(.*?\.(?:sf2|sf3|sfz))(?:\s+(.+?))?\s*$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex FileAndChoice();

    /// <summary>"~/Sounds/piano.sf2 Grand Piano" is a file and the sound in it.</summary>
    public static (string Path, string Choice)? Split(string words) =>
        FileAndChoice().Match(words) is { Success: true } hit ? (hit.Groups[1].Value, hit.Groups[2].Value) : null;

    /// <summary><paramref name="allowed"/> says whether a file that an SFZ names may be opened.</summary>
    public static SoundBank Read(string path, string choice, ISoundFiles files, Func<string, bool> allowed)
    {
        try
        {
            switch (Path.GetExtension(path).ToLowerInvariant())
            {
                case ".sfz": return Sfz.Read(path, files, allowed);
                case ".sf3": throw new SongError("SF3 files are packed SoundFonts, which cannot be read here. Save it as .sf2 first.");
                default:
                    using (var font = new SoundFont(path)) return font.Instrument(choice);
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new SongError($"there is no file at {Path.GetFileName(path)}.", e); }
    }
}
