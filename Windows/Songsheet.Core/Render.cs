using Microsoft.ClearScript;

namespace Songsheet.Core;

/// <summary>
/// One bar of sound. Place is the place in the play line, or -1 for what rings on after the end.
/// Stems are the tracks before the shared reverb, echo and master, by the engine's name for them: "part/sound/number".
/// </summary>
public sealed record RenderBar(float[] Left, float[] Right, int Place, IReadOnlyList<(string Name, float[] Left, float[] Right)> Stems);

/// <summary>
/// Makes a whole song, or one part of it, bar by bar, as fast as it goes. Use it from one thread.
/// Looped, it is one round that can go round and round without a seam; the bars before that round are empty.
/// </summary>
public sealed class Render : IDisposable
{
    public const int Rate = 44100;

    private readonly Script script = new(["tables", "reader", "instruments", "sound", "session"], "Studio");
    private readonly ScriptObject whole;

    public int Bars { get; }

    public Render(string text, Materials materials, int? place = null, bool stems = false, bool looped = false)
    {
        try
        {
            whole = script.Call(script.Root, looped ? "Loop" : "Whole", text, materials.Hand(script), place ?? -1, stems) as ScriptObject ?? throw new SongError("The sound engine gave no answer.");
            Bars = Convert.ToInt32(whole["bars"]);
            if (Bars <= 0) throw new SongError("There is no music in this song yet.");
        }
        catch { script.Dispose(); throw; }
    }

    public RenderBar? Next()
    {
        if (script.Call(whole, "next") is not ScriptObject bar) return null;
        List<(string, float[], float[])> stems = [];
        if (bar["names"] is ScriptObject names && bar["stems"] is ScriptObject sounds)
            foreach (var i in names.PropertyIndices)
                if (names[i] is string name && sounds[name] is ScriptObject pair) stems.Add((name, script.Floats(pair[0]), script.Floats(pair[1])));
        return new(script.Floats(bar["L"]), script.Floats(bar["R"]), Convert.ToInt32(bar["place"]), stems);
    }

    public void Dispose() => script.Dispose();
}
