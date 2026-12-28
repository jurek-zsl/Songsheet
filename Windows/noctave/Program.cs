using System.Globalization;
using System.Text;
using Songsheet.Core;

// noctave: Songsheet without the window. "noctave mcp" is the server for Claude and Codex.

const string usage = """
    noctave guide                          the language guide
    noctave check song.song                problems, length and parts
    noctave measure song.song [part]       loudness, peaks and balance, as JSON
    noctave save song.song out.wav         also out.m4a, .mid, .musicxml, or a folder for separate tracks
    noctave loop song.song out.wav [part]  one round, to go round and round without a seam
    noctave import music.mid out.song      makes a song from a MIDI file
    noctave mcp                            server for Claude, Codex and other MCP clients
    """;

CultureInfo.CurrentCulture = CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture;
var utf8 = new UTF8Encoding(false);
try { Console.OutputEncoding = utf8; } catch (IOException) { } // there may be no window to tell
using var output = new StreamWriter(Console.OpenStandardOutput(), utf8) { NewLine = "\n", AutoFlush = true };
using var errors = new StreamWriter(Console.OpenStandardError(), utf8) { NewLine = "\n", AutoFlush = true };
ISoundFiles files = new PlainFiles();

try { return Run(); }
catch (Exception e) when (e is SongError or IOException or UnauthorizedAccessException)
{
    errors.WriteLine(e.Message);
    return 1;
}

string FileAt(int n) => args.Length > n ? Path.GetFullPath(args[n]) : throw new SongError(usage);

(string Text, Materials Materials) Song(string path)
{
    string text;
    try { text = SongFile.Read(path).Text; } catch (SongError) { throw new SongError($"{path} could not be read."); }
    var (materials, missing) = new SampleShelf(files).Open(Reader.Shared.Read(text), Path.GetDirectoryName(path));
    foreach (var line in missing.Values) errors.WriteLine(line);
    return (text, materials);
}

int? PlaceAt(int n, string text) =>
    args.Length > n ? Reader.Shared.Read(text).Place(args[n]) ?? throw new SongError($"There is no part called \"{args[n]}\".") : null;

int Run()
{
    switch (args.FirstOrDefault())
    {
        case "mcp":
            McpServer.Run(new McpTools(files, new NoApp()));
            return 0;
        case "guide":
            output.WriteLine(Shipped.Guide());
            return 0;
        case "check":
        {
            var (text, _) = Song(FileAt(1));
            var report = Reader.Shared.Read(text);
            foreach (var problem in report.Problems) output.WriteLine($"{args[1]}:{text.LineAndColumn(problem.Start).Line}: {problem.Text}");
            output.WriteLine($"{report.Bars} bars, {report.Seconds:F1} seconds, {report.Events} notes and hits, {report.Problems.Count} problems");
            return report.Problems.Count == 0 ? 0 : 1;
        }
        case "measure":
        {
            var (text, materials) = Song(FileAt(1));
            output.WriteLine(Measurements.Measure(text, materials, PlaceAt(2, text)).ToJson(indented: true));
            return 0;
        }
        case "save":
        {
            var target = FileAt(2);
            var (text, materials) = Song(FileAt(1));
            var kind = Path.GetExtension(target).ToLowerInvariant() switch
            {
                "" => ExportKind.Tracks,
                ".wav" => ExportKind.Wav,
                ".m4a" => ExportKind.M4a,
                ".mid" => ExportKind.Mid,
                ".musicxml" => ExportKind.MusicXml,
                _ => throw new SongError("The file name ends in .wav, .m4a, .mid or .musicxml, or has no ending for a folder of tracks."),
            };
            output.WriteLine(new Exporter(files).Save(text, materials, kind, target));
            return 0;
        }
        case "loop":
        {
            var target = FileAt(2);
            var (text, materials) = Song(FileAt(1));
            if (!Path.GetExtension(target).Equals(".wav", StringComparison.OrdinalIgnoreCase)) throw new SongError("A loop is a wav file, so the file name ends in .wav.");
            output.WriteLine(new Exporter(files).Save(text, materials, ExportKind.Loop, target, place: PlaceAt(3, text)));
            return 0;
        }
        case "import":
        {
            string source = FileAt(1), target = FileAt(2);
            byte[] data;
            try { data = File.ReadAllBytes(source); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new SongError($"{source} could not be read.", e); }
            var (text, said) = Exchange.Song(data, Path.GetFileNameWithoutExtension(source));
            foreach (var line in said) errors.WriteLine(line);
            if (Path.Exists(target)) throw new SongError($"{target} is there already.");
            using (var file = new FileStream(target, FileMode.CreateNew)) file.Write(utf8.GetBytes(text));
            output.WriteLine(target);
            return 0;
        }
        default: throw new SongError(usage);
    }
}
