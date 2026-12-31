using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Songsheet.Core;

/// <summary>A piece of a text, in UTF-16 units, as .NET strings and the engine count them.</summary>
public readonly record struct TextRange(int Start, int Length)
{
    public int End => Start + Length;
}

/// <summary>A small change of a song's text.</summary>
public sealed record TextChange(TextRange Range, string Text)
{
    public string In(string text) => string.Concat(text.AsSpan(0, Range.Start), Text, text.AsSpan(Range.End));
}

/// <summary>A number on a track, as the reader understood it. It may move from one value to another.</summary>
public sealed record Knob(double From, double To, string Text)
{
    [JsonIgnore] public bool Moves => From != To;
}

/// <summary>What the reader says about a song.</summary>
public sealed record Report
{
    public sealed record Problem(int Start, int End, string Text)
    {
        [JsonIgnore] public TextRange Range => new(Start, Math.Max(0, End - Start));
    }

    public sealed record Track
    {
        public required int Id { get; init; }
        public required string Sound { get; init; }
        public string? Drum { get; init; }
        public required string Kit { get; init; }
        /// <summary>It stands above the first part, and plays in all of them.</summary>
        public required bool Shared { get; init; }
        public required bool Mute { get; init; }
        public required bool Solo { get; init; }
        public required bool Silent { get; init; }
        public required int Bars { get; init; }
        public required IReadOnlyDictionary<string, Knob> Knobs { get; init; }
        [JsonIgnore] public string Name => (Drum ?? Sound) + (Kit.Length == 0 ? "" : " " + Kit);
        /// <summary>The name the engine gives its loudness under.</summary>
        [JsonIgnore] public string Meter => Drum ?? Sound;
    }

    public sealed record Section
    {
        public required string Name { get; init; }
        public required int Bars { get; init; }
        /// <summary>The engine says nothing here for a part without a bar in it.</summary>
        [JsonConverter(typeof(NothingIsZero))] public required double Seconds { get; init; }
        [JsonConverter(typeof(NothingIsZero))] public required double Tempo { get; init; }
        public required double Beats { get; init; }
        public required int Start { get; init; }
        public required IReadOnlyList<int> Tracks { get; init; }
        public required IReadOnlyDictionary<string, Knob> Master { get; init; }
        public required IReadOnlyList<Bus> Buses { get; init; }
    }

    /// <summary>Lines that are mixed together first.</summary>
    public sealed record Bus(string Name, IReadOnlyDictionary<string, Knob> Knobs);

    public required double Tempo { get; init; }
    public required double Swing { get; init; }
    public required double Beats { get; init; }
    public required double Volume { get; init; }
    public required int Events { get; init; }
    public required int Bars { get; init; }
    public required double Seconds { get; init; }
    /// <summary>The parts in the order they are played, as numbers of <see cref="Sections"/>.</summary>
    public required IReadOnlyList<int> Order { get; init; }
    public required IReadOnlyList<Problem> Problems { get; init; }
    public required IReadOnlyDictionary<string, string> Samples { get; init; }
    public required IReadOnlyDictionary<string, int[]> SampleAt { get; init; }
    /// <summary>Sounds and recordings that the song made itself.</summary>
    public required IReadOnlyList<string> OwnSounds { get; init; }
    /// <summary>The Scala files of the song's own scales, by their name.</summary>
    public required IReadOnlyDictionary<string, string> Files { get; init; }
    /// <summary>Sounds and samples made in this song.</summary>
    public required IReadOnlyList<string> Own { get; init; }
    public required IReadOnlyDictionary<string, Knob> Master { get; init; }
    public required IReadOnlyList<Track> Tracks { get; init; }
    public required IReadOnlyList<Section> Sections { get; init; }

    /// <summary>Whether other files have to be opened before the song can sound as it should.</summary>
    [JsonIgnore] public bool NeedsFiles => Samples.Count > 0 || Files.Count > 0;

    public Track? TrackOf(int id) => Tracks.FirstOrDefault(t => t.Id == id);

    /// <summary>Finds a part by its name, or by its number in the play line, counted from 1.</summary>
    public int? Place(string part)
    {
        var wanted = part.Trim();
        for (var i = 0; i < Order.Count; i++)
            if (string.Equals(Sections[Order[i]].Name, wanted, StringComparison.OrdinalIgnoreCase)) return i;
        return int.TryParse(wanted, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var n) && n >= 1 && n <= Order.Count ? n - 1 : null;
    }
}

internal sealed class NothingIsZero : JsonConverter<double>
{
    public override bool HandleNull => true;
    public override double Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options) => reader.TokenType == JsonTokenType.Null ? 0 : reader.GetDouble();
    public override void Write(Utf8JsonWriter writer, double value, JsonSerializerOptions options) => writer.WriteNumberValue(value);
}

public enum Ink { Word, Drum, Note, Chord, Section, Rest, Comment }
public readonly record struct Mark(Ink Ink, TextRange Range);

/// <summary>One drum line in the beat grid. Cells are the signs of its steps, or null if the bar is written another way.</summary>
public sealed record BeatRow(int Id, int Bars, IReadOnlyList<string>? Cells);

/// <summary>Everything the language knows.</summary>
public sealed class Catalog
{
    /// <summary>Usual is what it is when the song says nothing. Below Low it means off.</summary>
    public sealed record Spec(bool IsRate, double Low, double High, double Usual, string About);
    public sealed record Group(string Name, IReadOnlyList<string> Sounds);

    public string Version { get; }
    public IReadOnlyDictionary<string, string> Sounds { get; }
    /// <summary>The sounds in groups, for a list to choose from.</summary>
    public IReadOnlyList<Group> Groups { get; }
    public IReadOnlyDictionary<string, int> Drums { get; }
    public IReadOnlyDictionary<string, string> Kits { get; }
    /// <summary>Everything else there is, as titles with lines below them.</summary>
    public IReadOnlyList<Group> More { get; }
    public IReadOnlyDictionary<string, string> Words { get; }
    public IReadOnlyDictionary<string, Spec> Knobs { get; }
    public IReadOnlyDictionary<string, Spec> Master { get; }
    /// <summary>Hand drums, which have strokes instead of notes.</summary>
    public IReadOnlySet<string> Hands { get; }
    /// <summary>The numbers that a bus takes.</summary>
    public IReadOnlySet<string> Bus { get; }
    public IReadOnlyList<string> Waves { get; }
    public IReadOnlyList<string> Chords { get; }
    public IReadOnlyList<string> Rates { get; }

    internal Catalog(string json)
    {
        using var document = JsonDocument.Parse(json);
        var all = document.RootElement;
        T Get<T>(string key) => all.GetProperty(key).Deserialize<T>()!;
        IReadOnlyList<Group> Rows(string key) => [.. all.GetProperty(key).EnumerateArray().Select(row => new Group(row[0].GetString()!, row[1].Deserialize<string[]>()!))];
        IReadOnlyDictionary<string, Spec> Specs(string key) => all.GetProperty(key).EnumerateObject().ToDictionary(p => p.Name, p =>
        {
            var row = p.Value.EnumerateArray().ToArray();
            double Number(int i) => row.Length > i && row[i].ValueKind == JsonValueKind.Number ? row[i].GetDouble() : 0;
            return new Spec(row[0].ValueKind == JsonValueKind.String, Number(0), Number(1), Number(2), row[^1].ValueKind == JsonValueKind.String ? row[^1].GetString()! : "");
        });
        Version = Get<string>("version");
        Sounds = Get<Dictionary<string, string>>("sounds");
        Groups = Rows("groups");
        More = Rows("more");
        Drums = Get<Dictionary<string, int>>("drums");
        Kits = Get<Dictionary<string, string>>("kits");
        Words = Get<Dictionary<string, string>>("words");
        Knobs = Specs("knobs");
        Master = Specs("master");
        Hands = Get<HashSet<string>>("hands");
        Bus = Get<HashSet<string>>("bus");
        Waves = Get<string[]>("waves");
        Chords = Get<string[]>("chords");
        Rates = Get<string[]>("rates");
    }
}
