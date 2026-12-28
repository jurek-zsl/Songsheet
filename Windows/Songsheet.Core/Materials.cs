using Microsoft.ClearScript;

namespace Songsheet.Core;

/// <summary>A sound file in memory: two sides, 44100 numbers a second.</summary>
public sealed record Wave(float[] Left, float[] Right);

/// <summary>Everything a song needs from other files.</summary>
public sealed class Materials
{
    /// <summary>Recordings, by their name in the song.</summary>
    public Dictionary<string, Wave> Waves { get; } = [];
    /// <summary>What is in the Scala files, by the path that the song gives.</summary>
    public Dictionary<string, string> Scales { get; } = [];

    /// <summary>The user's own recordings and scales, handed to the engine.</summary>
    public ScriptObject Hand(Script script)
    {
        var all = script.Object();
        var scales = script.Object();
        foreach (var (path, text) in Scales) scales[path] = text;
        all[".scl"] = scales;
        foreach (var (name, wave) in Waves) all[name] = script.Array(script.Floats32(wave.Left), script.Floats32(wave.Right));
        return all;
    }
}
