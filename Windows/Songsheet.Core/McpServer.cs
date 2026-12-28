using System.Collections.Concurrent;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Songsheet.Core;

/// <summary>
/// The Model Context Protocol over standard input and output: one JSON message a line.
/// It knows the parts that a server with tools needs, and nothing of the songs; those are in <see cref="McpTools"/>.
/// </summary>
public sealed class McpServer
{
    private static readonly string[] versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
    private static readonly JsonSerializerOptions plain = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private readonly McpTools tools;
    private readonly Action<byte[]> output;
    private readonly Lock gate = new();
    private readonly ConcurrentDictionary<string, CancellationTokenSource> calls = new();
    private readonly BlockingCollection<Action> work = [];
    private readonly Thread worker;

    public McpServer(McpTools tools, Action<byte[]> output)
    {
        (this.tools, this.output) = (tools, output);
        worker = new(() => { foreach (var call in work.GetConsumingEnumerable()) call(); }) { IsBackground = true, Name = "songsheet.mcp" };
        worker.Start();
    }

    /// <summary>Reads until the other side hangs up.</summary>
    public static void Run(McpTools tools)
    {
        using var write = Console.OpenStandardOutput();
        using var read = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        var server = new McpServer(tools, line => { try { write.Write(line); write.Flush(); } catch (IOException) { } });
        while (read.ReadLine() is { } line) server.Take(line);
        server.Finish();
    }

    /// <summary>Waits for the calls that are still being worked on.</summary>
    public void Finish()
    {
        work.CompleteAdding();
        worker.Join();
    }

    private void Send(JsonNode? id, string kind, JsonNode content)
    {
        var line = new JsonObject { ["id"] = id, ["jsonrpc"] = "2.0", [kind] = content }.ToJsonString(plain) + "\n";
        lock (gate) output(Encoding.UTF8.GetBytes(line));
    }
    private void Fail(JsonNode? id, int code, string message) => Send(id, "error", new JsonObject { ["code"] = code, ["message"] = message });

    /// <summary>A text, or null if it is something else. Half a sign, such as one part of an emoji, is no text either.</summary>
    private static string? Word(JsonElement from, string key)
    {
        try { return from.ValueKind == JsonValueKind.Object && from.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null; }
        catch (InvalidOperationException) { return null; }
    }
    private static JsonElement Part(JsonElement from, string key) => from.ValueKind == JsonValueKind.Object && from.TryGetProperty(key, out var value) ? value : default;

    public void Take(string line)
    {
        if (string.IsNullOrWhiteSpace(line)) return;
        JsonElement message;
        try { message = JsonSerializer.Deserialize<JsonElement>(line); } catch (JsonException) { message = default; }
        if (message.ValueKind != JsonValueKind.Object) { Fail(null, -32700, "This is not JSON."); return; }
        if (Word(message, "method") is not { } method) return; // an answer; we never ask anything
        JsonElement given = Part(message, "params"), about = Part(message, "id");
        if (about.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null)
        {
            if (method == "notifications/cancelled" && Part(given, "requestId") is { ValueKind: not JsonValueKind.Undefined } which && calls.TryGetValue(which.GetRawText(), out var call)) call.Cancel();
            return;
        }
        var id = JsonNode.Parse(about.GetRawText());
        switch (method)
        {
            case "initialize":
                Send(id, "result", new JsonObject
                {
                    ["protocolVersion"] = Word(given, "protocolVersion") is { } asked && versions.Contains(asked) ? asked : versions[0],
                    ["capabilities"] = new JsonObject { ["tools"] = new JsonObject(), ["resources"] = new JsonObject() },
                    ["serverInfo"] = new JsonObject { ["name"] = "songsheet", ["title"] = "Songsheet", ["version"] = typeof(McpServer).Assembly.GetName().Version!.ToString(2) },
                    ["instructions"] = McpTools.Instructions,
                });
                break;
            case "ping": Send(id, "result", new JsonObject()); break;
            case "tools/list": Send(id, "result", new JsonObject { ["tools"] = McpTools.List() }); break;
            case "resources/list": Send(id, "result", new JsonObject { ["resources"] = new JsonArray(McpTools.GuideResource()) }); break;
            case "resources/templates/list": Send(id, "result", new JsonObject { ["resourceTemplates"] = new JsonArray() }); break;
            case "resources/read":
                if (Word(given, "uri") != McpTools.GuideAddress) { Fail(id, -32002, "There is no such resource."); break; }
                Send(id, "result", new JsonObject { ["contents"] = new JsonArray(new JsonObject { ["uri"] = McpTools.GuideAddress, ["mimeType"] = "text/markdown", ["text"] = Shipped.Guide() }) });
                break;
            case "tools/call":
                var name = Word(given, "name") ?? "";
                if (!McpTools.Names.Contains(name)) { Fail(id, -32602, $"There is no tool called {name}."); break; }
                var stop = new CancellationTokenSource();
                calls[about.GetRawText()] = stop;
                work.Add(() => Answer(id, about.GetRawText(), name, Part(given, "arguments"), stop));
                break;
            default: Fail(id, -32601, $"{method} is not known here."); break;
        }
    }

    private void Answer(JsonNode? id, string key, string name, JsonElement arguments, CancellationTokenSource stop)
    {
        string text;
        var bad = false;
        try
        {
            stop.Token.ThrowIfCancellationRequested();
            text = tools.Call(name, arguments, stop.Token);
        }
        catch (OperationCanceledException) { return; }
        catch (Exception e) { (text, bad) = (e.Message, true); } // one bad call must not end the server
        finally { calls.TryRemove(new(key, stop)); }
        Send(id, "result", new JsonObject { ["content"] = new JsonArray(new JsonObject { ["type"] = "text", ["text"] = text }), ["isError"] = bad });
    }
}
