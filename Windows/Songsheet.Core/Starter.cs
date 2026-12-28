namespace Songsheet.Core;

/// <summary>Where a starter stands in the list. The first number of the file's name says it.</summary>
public enum Shelf
{
    /// <summary>Start from one of these</summary>
    Small,
    /// <summary>Listen to a whole song</summary>
    Whole,
    /// <summary>Many kinds of music</summary>
    Kinds,
}

/// <summary>A song that comes with the app.</summary>
public sealed record Starter(string Name, string About, string Text, Shelf Shelf)
{
    private static readonly Lazy<IReadOnlyList<Starter>> all = new(() =>
        [.. Directory.GetFiles(Shipped.PathOf("Starters"), "*.song").OrderBy(Path.GetFileName, StringComparer.Ordinal).Select(Open).OfType<Starter>()]);

    public static IReadOnlyList<Starter> All => all.Value;
    public static IEnumerable<Starter> On(Shelf shelf) => All.Where(s => s.Shelf == shelf);

    /// <summary>"10 Name.song" begins with "// what it is"; the tens are whole songs, and from 30 on come the kinds of music.</summary>
    private static Starter? Open(string path)
    {
        var text = SongFile.Read(path).Text;
        var cut = text.IndexOf('\n');
        if (cut < 0 || !text.StartsWith("// ")) return null;
        var file = Path.GetFileNameWithoutExtension(path);
        return new(file[3..], text[3..cut], text[(cut + 1)..], file[0] == '1' ? Shelf.Whole : file[0] < '3' ? Shelf.Small : Shelf.Kinds);
    }
}
