using System.Text;
using Microsoft.ClearScript;

namespace Songsheet.Core;

/// <summary>Songs in and out: MIDI files both ways, and MusicXML out.</summary>
public static class Exchange
{
    private static T With<T>(string method, Func<Script, object?[]> arguments, Func<Script, ScriptObject, T> read)
    {
        using var script = new Script(["tables", "reader", "sheet", "midi"], "Trade");
        return script.Call(script.Root, method, arguments(script)) is ScriptObject made ? read(script, made) : throw new SongError("The sound engine gave no answer.");
    }

    public static byte[] Midi(string text, Materials materials) => With("toMidi", s => [text, materials.HandScales(s)], (s, made) => s.Bytes(made["bytes"]));

    public static byte[] Sheet(string text, Materials materials, string title) =>
        With("toXML", s => [text, materials.HandScales(s), title], (_, made) => Encoding.UTF8.GetBytes(made["text"] as string ?? ""));

    /// <summary>A song made from a MIDI file, and what had to be left out, as sentences.</summary>
    public static (string Text, IReadOnlyList<string> Said) Song(byte[] midi, string name)
    {
        if (midi.Length >= 20_000_000) throw new SongError("This MIDI file is too large.");
        return With("fromMidi", s => [s.Bytes8(midi), name], (_, made) =>
        {
            if (made["why"] is string why) throw new SongError(why);
            var said = made["said"] is ScriptObject list ? list.PropertyIndices.Select(i => list[i]).OfType<string>().ToArray() : [];
            return (made["text"] as string ?? "", (IReadOnlyList<string>)said);
        });
    }
}
