using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.ClearScript;

namespace Songsheet.Core;

/// <summary>What a knob belongs to.</summary>
public readonly record struct Holder
{
    internal object Key { get; private init; }
    public static Holder Track(int id) => new() { Key = id };
    public static Holder Bus(string name) => new() { Key = "bus:" + name };
    public static Holder Master => new() { Key = "master" };
    public static Holder Part => new() { Key = "part" };
}

/// <summary>A number or a move such as 20>80, a word that is on, or nothing: the word goes away.</summary>
public readonly record struct KnobValue
{
    internal object? Given { get; private init; }
    public static KnobValue Number(string number) => new() { Given = number };
    public static KnobValue Number(double number) => new() { Given = number.ToString(CultureInfo.InvariantCulture) };
    public static KnobValue Word => new() { Given = true };
    public static KnobValue Nothing => default;
}

/// <summary>What happens to a bar of the beat grid.</summary>
public readonly record struct BeatStep
{
    internal string Kind { get; private init; }
    internal int Number { get; private init; }
    /// <summary>The step goes on, loud, soft and off again.</summary>
    public static BeatStep Next(int step) => new() { Kind = "next", Number = step };
    public static BeatStep Finer => new() { Kind = "finer" };
    public static BeatStep Grid => new() { Kind = "grid" };
}

/// <summary>Reads Noctave, and works out the text changes behind the mixer and the beat grid. Safe to use from any thread.</summary>
public sealed partial class Reader
{
    public static Reader Shared { get; } = new();

    private static readonly JsonSerializerOptions json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private readonly Lock gate = new();
    private readonly Lazy<Catalog> catalog;
    private Script? script;

    public Reader() => catalog = new(() => new Catalog(Text("catalog")));

    public Catalog Catalog => catalog.Value;

    private T With<T>(Func<Script, T> body)
    {
        lock (gate) return body(script ??= new Script(["tables", "reader", "pages"], "Pages"));
    }
    private object? Ask(string method, params object?[] arguments) => With(s => s.Call(s.Root, method, arguments));
    private string Text(string method, params object?[] arguments) => Ask(method, arguments) as string ?? throw new SongError("The sound engine gave no answer.");
    private T Json<T>(string method, params object?[] arguments)
    {
        var said = Text(method, arguments);
        // half an emoji is no text for .NET; the engine writes it as \ud83c, and whole ones as they are
        if (said.Contains(@"\ud", StringComparison.Ordinal)) said = HalfSign().Replace(said, @"\ufffd");
        try { return JsonSerializer.Deserialize<T>(said, json)!; }
        catch (JsonException e) { throw new SongError("The sound engine gave an answer that cannot be read.", e); }
    }

    [GeneratedRegex(@"(?<=(?<!\\)(?:\\\\)*)\\ud[89a-f][0-9a-f]{2}")] private static partial Regex HalfSign();

    public Report Read(string text)
    {
        var report = Json<Report>("report", text);
        // a part without a bar has no tempo of its own yet
        return report.Sections.All(s => s.Tempo > 0) ? report : report with { Sections = [.. report.Sections.Select(s => s.Tempo > 0 ? s : s with { Tempo = report.Tempo })] };
    }

    /// <summary>Whether a text is a Scala file with a scale in it.</summary>
    public bool IsScala(string text) => Ask("isScala", text) is true;

    public IReadOnlyList<Mark> Marks(string text)
    {
        var all = With(s => s.Ints(s.Call(s.Root, "marks", text)));
        var marks = new List<Mark>(all.Length / 3);
        for (var i = 0; i + 2 < all.Length; i += 3)
            if (Enum.IsDefined((Ink)all[i])) marks.Add(new((Ink)all[i], new(all[i + 1], all[i + 2] - all[i + 1])));
        return marks;
    }

    /// <summary>Gives null if there is nothing to change.</summary>
    private TextChange? Change(string method, params object?[] arguments) => With(s =>
    {
        if (s.Call(s.Root, method, arguments) is not ScriptObject edit || edit[0] is not int from || edit[1] is not int to || edit[2] is not string text) return null;
        return new TextChange(new(from, to - from), text);
    });

    public TextChange? Put(string text, int part, Holder on, string word, KnobValue value) => Change("put", text, part, on.Key, word, value.Given);
    public TextChange? SetTempo(string text, int part, int tempo) => Change("tempo", text, part, tempo);
    public TextChange? AddLine(string text, int part, string line) => Change("line", text, part, line);
    public TextChange? AddSound(string text, int part, string name) => Change("addSound", text, part, name);
    public TextChange? Step(string text, int track, int bar, BeatStep step) => Change("step", text, track, bar, step.Kind, step.Number);
    public IReadOnlyList<BeatRow> Beat(string text, int part, int bar) => Json<BeatRow[]>("beat", text, part, bar);

    /// <summary>A small song in which one sound, or one drum kit, can be heard.</summary>
    public string Taste(string text, string sound, string kit = "") => Text("taste", text, sound, kit);
}

public static class TextPlaces
{
    /// <summary>Line and column, counted from 1, of a place in UTF-16 units. A column is a sign that people see, also if it is made of several units.</summary>
    public static (int Line, int Column) LineAndColumn(this string text, int at)
    {
        var before = text.AsSpan(0, Math.Clamp(at, 0, text.Length));
        return (before.Count('\n') + 1, new StringInfo(before[(before.LastIndexOf('\n') + 1)..].ToString()).LengthInTextElements + 1);
    }
}
