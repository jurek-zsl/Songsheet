using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Songsheet.Core.Tests;

public class McpTests : Home
{
    private readonly McpTools tools = new(new PlainFiles(), new NoApp());
    private readonly string songs;

    public McpTests() => Directory.CreateDirectory(songs = At("Songs"));

    private string Call(string name, object arguments) => tools.Call(name, JsonSerializer.SerializeToElement(arguments), default);
    private string Refused(string name, object arguments) => Assert.Throws<SongError>(() => Call(name, arguments)).Message;
    private string Song(string text, params string[] names)
    {
        var path = Path.Combine([songs, .. names]);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, text);
        return path;
    }

    /// <summary>What the server answers to these lines.</summary>
    private List<JsonNode> Talk(params string[] lines)
    {
        List<JsonNode> said = [];
        var server = new McpServer(tools, line =>
        {
            Assert.Equal((byte)'\n', line[^1]);
            Assert.DoesNotContain((byte)'\n', line[..^1]);
            lock (said) said.Add(JsonNode.Parse(line)!);
        });
        foreach (var line in lines) server.Take(line);
        server.Finish();
        return said;
    }

    [Fact]
    public void EditsWorkInAFileWithWindowsLines()
    {
        var song = Song("tempo 120\r\npiano: C4\r\n", "a.song");
        Assert.StartsWith($"Saved {song}\nNo problems.", Call("edit_song", new { path = "a", edits = new[] { new { old = "tempo 120\npiano: C4", @new = "tempo 90\npiano: D4" } } }));
        Assert.Equal("tempo 90\r\npiano: D4\r\n", File.ReadAllText(song));
        Call("edit_song", new { path = "a", text = "tempo 80\npiano: E4\n" });
        Assert.Equal("tempo 80\r\npiano: E4\r\n", File.ReadAllText(song));
        Assert.Equal(["tempo 120\r\npiano: C4\r\n", "tempo 90\r\npiano: D4\r\n"], Directory.GetFiles(Places.EarlierVersions).Select(File.ReadAllText).Order());
    }

    [Fact]
    public void AnEditThatDoesNotFitChangesNothing()
    {
        var song = Song("kick: x x", "a.song");
        Assert.Contains("is in the song 2 times", Refused("edit_song", new { path = "a", edits = new[] { new { old = "kick", @new = "snare" }, new { old = "x", @new = "o" } } }));
        Assert.Contains("is in the song 0 times", Refused("edit_song", new { path = "a", edits = new[] { new { old = "bass", @new = "o" } } }));
        Assert.Equal("Give edits or text, not both.", Refused("edit_song", new { path = "a", text = "C4", edits = new[] { new { old = "x", @new = "o" } } }));
        Assert.Equal("Give edits or text.", Refused("edit_song", new { path = "a" }));
        Assert.Equal("Edit 1 needs an old and a new text.", Refused("edit_song", new { path = "a", edits = new[] { new { old = "" } } }));
        Assert.Equal("kick: x x", File.ReadAllText(song));
        Assert.False(Directory.Exists(Places.EarlierVersions));
    }

    [Fact]
    public void PathsAreReadInEveryForm()
    {
        Song("C4", "a.song");
        var deep = Song("D4", "sub", "a.song");
        string Read(string path) => Call("read_song", new { path });
        Assert.All(["a", "a.song", "sub/../a"], p => Assert.Equal("C4", Read(p)));
        Assert.All(["sub/a", "sub/a.song", deep], p => Assert.Equal("D4", Read(p)));
        if (OperatingSystem.IsWindows()) Assert.All([@"sub\a", "SUB/A.SONG", deep.ToUpperInvariant()], p => Assert.Equal("D4", Read(p)));
        Assert.Contains("outside the songs folder", Refused("read_song", new { path = "../a" }));
        Assert.Equal($"There is no song at {Path.Combine(songs, "b.song")}. Call list_songs.", Refused("read_song", new { path = "b" }));
    }

    [Fact]
    public void SongsAreListed()
    {
        Song("C4", "b.song");
        Song("C4", "sub", "Zażółć.song");
        Song("C4", ".hidden", "c.song");
        Song("no", "notes.txt");
        Link(Path.Combine(songs, "round"), songs, folder: true);
        var lines = Call("list_songs", new { }).Split('\n');
        Assert.Equal([$"Songs folder: {songs}", "- b.song", $"- {Path.Combine("sub", "Zażółć.song")}", "", "Starters, for read_song:"], lines[..5]);
        Assert.Equal(5 + 31, lines.Length);
    }

    [Fact]
    public void NewSongsHaveSafeNames()
    {
        Assert.StartsWith($"Created {Path.Combine(songs, "My Song.song")}\n", Call("create_song", new { name = "My Song.song", text = "C4\r\nD4" }));
        Assert.Equal("C4\nD4", File.ReadAllText(Path.Combine(songs, "My Song.song")));
        Assert.Equal("There is a song called My Song.song already. Choose another name, or use edit_song.", Refused("create_song", new { name = "My Song", text = "C4" }));
        Assert.StartsWith($"Created {Path.Combine(songs, "_con.song")}\n", Call("create_song", new { name = "con", text = "C4" }));
        Assert.Equal("Give the song a name.", Refused("create_song", new { name = " . ", text = "C4" }));
        Assert.Equal("name must be text.", Refused("create_song", new { name = 5, text = "C4" }));
        Assert.Equal("text is missing.", Refused("create_song", new { name = "x", text = (string?)null }));
    }

    [Fact]
    public void TheAnswerSaysWhatIsWrong()
    {
        Assert.StartsWith("1 problems:\n- line 2, column 11: \"H9\"", Call("check_song", new { text = "// 🎹\npiano: C4 H9" }));
        Assert.Contains("Note: in b, piano has 2 bars and the part has 3, so its repeat is cut off.", Call("check_song", new { text = "[b]\npiano: C4 | D4\nbass: C2 | D2 | E2" }));
        Song(Tiny, "a.song");
        Assert.Contains("The parts are: a, b.", Refused("measure_song", new { path = "a", part = "zz" }));
        Assert.Contains("\"name\":\"b\"", Call("measure_song", new { path = "a", part = 2 }));
        Assert.Contains("songs of up to 15 minutes", Refused("measure_song", new { text = "tempo 60\npiano: " + string.Join(" | ", Enumerable.Repeat("C4", 300)) }));
        Assert.Equal("The Songsheet app is not running.", Refused("play_song", new { path = "a" }));
    }

    [Fact]
    public void ToolsAreTheSameAsOnTheMac()
    {
        // Windows has no version history of its own
        var mac = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "tools.json"))
            .Replace("The version before the change stays in the file's version history.", "The version before the change is kept in Songsheet's folder \\\"Earlier versions\\\".");
        var here = Assert.Single(Talk("""{"jsonrpc":"2.0","id":1,"method":"tools/list"}"""))["result"]!["tools"];
        Assert.True(JsonNode.DeepEquals(JsonNode.Parse(mac), here), here!.ToJsonString());
    }

    [Fact]
    public void TheServerAnswersAsTheProtocolSays()
    {
        var said = Talk(
            """{"jsonrpc":"2.0","id":"a","method":"initialize","params":{"protocolVersion":"2025-06-18"}}""",
            """{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":"1999-01-01"}}""",
            """{"jsonrpc":"2.0","method":"notifications/initialized"}""",
            "", "not json", "[1]",
            """{"jsonrpc":"2.0","id":3,"method":"no/such"}""",
            """{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"no_such"}}""",
            """{"jsonrpc":"2.0","id":5,"method":"resources/read","params":{"uri":"noctave://guide"}}""",
            """{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"check_song","arguments":{"text":"// \ud83c\npiano: C4"}}}""");
        Assert.Equal(("a", "2025-06-18", "2.0"), (said[0]["id"]!.ToString(), said[0]["result"]!["protocolVersion"]!.ToString(), said[0]["result"]!["serverInfo"]!["version"]!.ToString()));
        Assert.Equal("2025-11-25", said[1]["result"]!["protocolVersion"]!.ToString());
        Assert.Equal([-32700, -32700, -32601, -32602], said[2..6].Select(m => m["error"]!["code"]!.GetValue<int>()));
        Assert.True(said[2].AsObject().ContainsKey("id") && said[2]["id"] is null);
        Assert.Equal(Shipped.Guide(), said[6]["result"]!["contents"]![0]!["text"]!.ToString());
        Assert.Equal(6, said[7]["id"]!.GetValue<int>()); // half an emoji is a mistake that gets an answer
    }

    [Fact]
    public void ACancelledCallGivesNoAnswer()
    {
        var slow = JsonSerializer.Serialize("tempo 60\npiano: " + string.Join(" | ", Enumerable.Repeat("C4 E4 G4 C5", 100)));
        var said = Talk(
            """{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"measure_song","arguments":{"text":""" + slow + "}}}",
            """{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":1}}""",
            """{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"playing_now"}}""");
        Assert.Equal([2], said.Select(m => m["id"]!.GetValue<int>()));
        Assert.Equal("The app is not running.", said[0]["result"]!["content"]![0]!["text"]!.ToString());
    }

    /// <summary>An app that has one song open, with changes that are not saved yet.</summary>
    private sealed class OpenApp(string path) : IAppLink
    {
        public readonly List<LinkRequest> Asked = [];
        public string Text = "C4 C4";
        public LinkReply? Ask(LinkRequest request)
        {
            Asked.Add(request);
            if (request.Action == LinkAction.Write) Text = request.Text!;
            return request.Action == LinkAction.Read ? new() { Text = Text } : new() { Open = [path], Playing = new("a", path, "b", 2, 8, true) };
        }
        public LinkReply Need(LinkRequest request) => Ask(request)!;
    }

    [Fact]
    public void ASongOpenInTheAppIsChangedThere()
    {
        var path = At("elsewhere.song"); // outside the songs folder, but the user has it open
        File.WriteAllText(path, "C4");
        var app = new OpenApp(path);
        var with = new McpTools(new PlainFiles(), app);
        string Ask(string name, object arguments) => with.Call(name, JsonSerializer.SerializeToElement(arguments), default);
        Assert.Equal("C4 C4", Ask("read_song", new { path }));
        Ask("edit_song", new { path, text = "D4" });
        Assert.Equal(("D4", "C4"), (app.Text, File.ReadAllText(path)));
        Assert.Equal("Playing elsewhere.song. It goes on until it is stopped.", Ask("play_song", new { path, loop = true }));
        Assert.Equal((LinkAction.Play, true), (app.Asked[^1].Action, app.Asked[^1].Loop));
        Assert.Equal($"Open songs: {path}\nPlaying a: b, bar 2 of 8, this part again and again", Ask("playing_now", new { }));
        Assert.Contains($"Also open in the app:\n- {path}", Ask("list_songs", new { }));
    }

    [Fact]
    public void TheAppUnderstandsTheSameLines()
    {
        Assert.Equal("""{"action":"play","path":"a","place":1,"loop":true}""", new LinkRequest(LinkAction.Play) { Path = "a", Place = 1, Loop = true }.ToJson());
        Assert.Equal(new("a", null, "", 1, 2, false), LinkReply.FromJson("""{"playing":{"song":"a","part":"","bar":1,"bars":2,"looping":false}}""").Playing);
    }

    [Fact]
    public void ASongsFolderThatIsNoneOpensNothing()
    {
        File.WriteAllText(At("settings.json"), "{\"Songs\":\"\"}");
        File.WriteAllText(At("out.song"), "piano: C4");
        Assert.Contains("outside the songs folder", Refused("read_song", new { path = At("out.song") }));
    }

    [Theory]
    [InlineData("read_song")]
    [InlineData("import_midi")]
    public void AnotherComputerIsNotAsked(string tool)
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has these paths.");
        System.Collections.Concurrent.ConcurrentQueue<string> seen = [];
        SafePath.Looking.Value = seen.Enqueue;
        Assert.Contains("outside the songs folder", Refused(tool, new { path = @"\\songsheet-test.invalid\share\a.song" }));
        Assert.Contains("outside the songs folder", Call("check_song", new { text = @"sample x: \\songsheet-test.invalid\share\a.wav" + "\nx: x" }));
        File.WriteAllText(Path.Combine(songs, "far.sfz"), @"<region> sample=\\songsheet-test.invalid\share\a.wav");
        Assert.Contains("outside the songs folder", Call("check_song", new { text = "sample x: " + Path.Combine(songs, "far.sfz") + "\nx: C4" }));
        SafePath.Looking.Value = null;
        Assert.Contains(seen, path => path.EndsWith("far.sfz", StringComparison.Ordinal)); // so it does hear of paths
        Assert.DoesNotContain(seen, path => path.Contains("songsheet-test.invalid", StringComparison.Ordinal));
    }
}
