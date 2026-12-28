using Microsoft.ClearScript;

namespace Songsheet.Core;

/// <summary>A sound file in memory: two sides, 44100 numbers a second.</summary>
public sealed record Wave(float[] Left, float[] Right);

/// <summary>Everything a song needs from other files.</summary>
public sealed class Materials
{
    /// <summary>Recordings, by their name in the song.</summary>
    public Dictionary<string, Wave> Waves { get; } = [];
    /// <summary>SoundFont and SFZ instruments, by their name in the song.</summary>
    public Dictionary<string, SoundBank> Banks { get; } = [];
    /// <summary>What is in the Scala files, by the path that the song gives.</summary>
    public Dictionary<string, string> Scales { get; } = [];

    /// <summary>The user's own recordings and scales, handed to the engine.</summary>
    public ScriptObject Hand(Script script)
    {
        var all = script.Object();
        all[".scl"] = HandScales(script);
        foreach (var (name, wave) in Waves) all[name] = script.Array(script.Floats32(wave.Left), script.Floats32(wave.Right));
        foreach (var (name, bank) in Banks)
        {
            object[] sounds = [.. bank.Recordings.Select(script.Floats32)];
            var made = script.Object();
            made["zones"] = script.Array([.. bank.Zones.Select(z => Hand(script, z, sounds))]);
            all[name] = made;
        }
        return all;
    }

    internal ScriptObject HandScales(Script script)
    {
        var scales = script.Object();
        foreach (var (path, text) in Scales) scales[path] = text;
        return scales;
    }

    private static ScriptObject Hand(Script script, Zone z, object[] sounds)
    {
        var zone = script.Object();
        foreach (var (key, value) in new (string, object)[]
        {
            ("low", z.Low), ("high", z.High), ("soft", z.Soft), ("loud", z.Loud), ("root", z.Root), ("cents", z.Cents), ("track", z.Track),
            ("gain", z.Gain), ("pan", z.Pan), ("hold", z.Hold), ("attack", z.Attack), ("decay", z.Decay), ("sustain", z.Sustain), ("release", z.Release),
            ("loop", z.Loop), ("start", z.Start), ("end", z.End), ("rate", z.Rate), ("L", sounds[z.Left]), ("R", sounds[z.Right]),
        }) zone[key] = value;
        return zone;
    }
}
