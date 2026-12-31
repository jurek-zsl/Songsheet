using System.Globalization;

namespace Songsheet.Core;

/// <summary>Where a path really leads, and which names are safe. The songs folder is a border for Claude and Codex, so this is strict.</summary>
public static class SafePath
{
    private const int MostLinks = 40;
    /// <summary>Whether two real paths are the same file.</summary>
    public static StringComparer Same { get; } = OperatingSystem.IsWindows() ? StringComparer.OrdinalIgnoreCase : StringComparer.Ordinal;

    /// <summary>
    /// The real place of a file, also of one that is not there yet: links and junctions in the folders above it are followed too.
    /// Links that go round in a circle, and paths that cannot be, lead to the root, which is inside nothing.
    /// </summary>
    public static string Real(string path) => TryReal(path) ?? Path.GetPathRoot(Path.GetFullPath("."))!;

    private static string? TryReal(string path)
    {
        var links = 0;
        try { return Follow(Path.GetFullPath(path), ref links) is var real && links <= MostLinks ? real : null; }
        catch (Exception e) when (e is ArgumentException or NotSupportedException or PathTooLongException) { return null; }
    }

    private static string Follow(string path, ref int links)
    {
        var root = Path.GetPathRoot(path)!;
        var here = root;
        foreach (var part in path[root.Length..].Split([Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar], StringSplitOptions.RemoveEmptyEntries))
        {
            var next = Path.Combine(here, part);
            if (Target(next) is not { } target) { here = next; continue; }
            if (++links > MostLinks) return root;
            here = Follow(Path.GetFullPath(target, here), ref links);
            if (links > MostLinks) return root;
        }
        return here;
    }

    /// <summary>For tests: hears of every path that is looked at on the disk.</summary>
    internal static AsyncLocal<Action<string>?> Looking { get; } = new();

    private static string? Target(string path)
    {
        Looking.Value?.Invoke(path);
        try { return (Directory.Exists(path) ? new DirectoryInfo(path) : (FileSystemInfo)new FileInfo(path)).LinkTarget; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    /// <summary>Whether this file is below a folder, after following links in both.</summary>
    public static bool IsInside(string path, string folder)
    {
        if (TryReal(folder) is not { } border || !MayBeInside(path, folder) || TryReal(path) is not { } real) return false;
        string[] mine = Parts(real), theirs = Parts(border);
        if (mine.Length <= theirs.Length || !theirs.Index().All(p => Same.Equals(p.Item, mine[p.Index]))) return false;
        if (!OperatingSystem.IsWindows()) return true;
        // \\?\ and \\.\ switch off the checks of Windows; a colon names a hidden stream; device names are no files
        return !path.StartsWith(@"\\?\") && !path.StartsWith(@"\\.\") && !mine[theirs.Length..].Any(p => p.Contains(':') || IsDevice(p));
    }

    /// <summary>
    /// Whether a path is on the same disk as a folder. It is told from the names alone. Windows signs in to another computer as soon as
    /// a path there is looked at, so a path that a song or Claude gives must pass here before anything else.
    /// </summary>
    internal static bool MayBeInside(string path, string folder)
    {
        try
        {
            var root = Path.GetPathRoot(Path.GetFullPath(path));
            return Same.Equals(root, Path.GetPathRoot(Path.GetFullPath(folder))) || Same.Equals(root, Path.GetPathRoot(Real(folder)));
        }
        catch (Exception e) when (e is ArgumentException or NotSupportedException or PathTooLongException) { return false; }
    }

    private static string[] Parts(string path) =>
        [Path.GetPathRoot(path)!, .. path[Path.GetPathRoot(path)!.Length..].Split([Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar], StringSplitOptions.RemoveEmptyEntries)];

    private static bool IsDevice(string name)
    {
        var stem = name.Split('.')[0].TrimEnd().ToUpperInvariant();
        return stem is "CON" or "PRN" or "AUX" or "NUL" or "CONIN$" or "CONOUT$"
            || (stem.Length == 4 && (stem.StartsWith("COM") || stem.StartsWith("LPT")) && "0123456789¹²³".Contains(stem[3]));
    }

    /// <summary>A name that people gave, as one that every system takes.</summary>
    public static string Clean(string name)
    {
        var plain = string.Concat(name.Select(c => c < 0x20 || "/\\:*?\"<>|".Contains(c) ? '-' : c)).Trim().TrimStart('.');
        var signs = new StringInfo(plain);
        if (signs.LengthInTextElements > 80) plain = signs.SubstringByTextElements(0, 80);
        plain = plain.TrimEnd(' ', '.');
        return IsDevice(plain) ? "_" + plain : plain;
    }

    /// <summary>"~/Music" is in the user's own folder.</summary>
    public static string Expand(string path)
    {
        if (path != "~" && !path.StartsWith("~/") && !path.StartsWith(@"~\")) return path;
        try { return Path.GetFullPath(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), path[1..].TrimStart('/', '\\'))); }
        catch (ArgumentException) { return path; } // no file can be called that
    }
}
