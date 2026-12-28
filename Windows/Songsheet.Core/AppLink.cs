using System.Text.Json;
using System.Text.Json.Serialization;

namespace Songsheet.Core;

public enum LinkAction { Status, Open, Read, Write, Play, Stop }

/// <summary>The private line between the noctave tool and the running app: one JSON line there, one back.</summary>
public sealed record LinkRequest(LinkAction Action)
{
    public string? Path { get; init; }
    public string? Text { get; init; }
    /// <summary>The place in the play line to start from.</summary>
    public int? Place { get; init; }
    public bool? Loop { get; init; }

    public string ToJson() => JsonSerializer.Serialize(this, LinkJson.Options);
    public static LinkRequest FromJson(string line) => JsonSerializer.Deserialize<LinkRequest>(line, LinkJson.Options)!;
}

public sealed record LinkReply
{
    public sealed record Now(string Song, string? Path, string Part, int Bar, int Bars, bool Looping);

    public string? Error { get; init; }
    public string? Text { get; init; }
    /// <summary>The files of the songs that are open in the app.</summary>
    public IReadOnlyList<string>? Open { get; init; }
    public Now? Playing { get; init; }

    public string ToJson() => JsonSerializer.Serialize(this, LinkJson.Options);
    public static LinkReply FromJson(string line) => JsonSerializer.Deserialize<LinkReply>(line, LinkJson.Options)!;
}

internal static class LinkJson
{
    public static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
    };
}

/// <summary>The tool's end of the line.</summary>
public interface IAppLink
{
    /// <summary>Gives null if the app is not running.</summary>
    LinkReply? Ask(LinkRequest request);
    /// <summary>Starts the app first if it is not running.</summary>
    LinkReply Need(LinkRequest request);
}

/// <summary>There is no app here.</summary>
public sealed class NoApp : IAppLink
{
    public LinkReply? Ask(LinkRequest request) => null;
    public LinkReply Need(LinkRequest request) => throw new SongError("The Songsheet app is not running.");
}
