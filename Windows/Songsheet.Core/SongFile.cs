using System.Globalization;
using System.Text;

namespace Songsheet.Core;

/// <summary>A song on the disk. The text always has \n at the end of a line; Crlf says that the file has the Windows kind.</summary>
public sealed record SongFile(string Text, bool Crlf)
{
    private static readonly UTF8Encoding strict = new(false, true);

    public static SongFile Read(string path)
    {
        try
        {
            using var reader = new StreamReader(path, strict, detectEncodingFromByteOrderMarks: true);
            var text = reader.ReadToEnd();
            var first = text.IndexOf('\n');
            return new(Plain(text), first > 0 && text[first - 1] == '\r');
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or DecoderFallbackException)
        {
            throw new SongError($"{Path.GetFileName(path)} could not be read as text.", e);
        }
    }

    internal static string Plain(string text) => text.Replace("\r\n", "\n").Replace('\r', '\n');

    /// <summary>The file is made beside the old one and then takes its place, so it is never half written.</summary>
    public static void Write(string path, string text, bool crlf) => Make(path, text, crlf, made => FileWork.Replace(made, path));

    private static void Make(string path, string text, bool crlf, Action<string> move)
    {
        var made = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(path))!, $".{Guid.NewGuid():N}.tmp");
        try
        {
            File.WriteAllText(made, crlf ? Plain(text).Replace("\n", "\r\n") : Plain(text), strict);
            move(made);
        }
        finally { File.Delete(made); }
    }

    /// <summary>A new file. An IOException if there is one already.</summary>
    public static void Create(string path, string text) => Make(path, text, crlf: false, made => File.Move(made, path));

    /// <summary>Windows has no version history of its own, so what was there is copied into Songsheet's folder.</summary>
    public static void KeepVersion(string path)
    {
        Directory.CreateDirectory(Places.EarlierVersions);
        var time = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HHmmss'Z'", CultureInfo.InvariantCulture);
        File.Copy(path, Path.Combine(Places.EarlierVersions, $"{Path.GetFileNameWithoutExtension(path)} {time} {Guid.NewGuid().ToString("N")[..4]}.song"));
    }
}
