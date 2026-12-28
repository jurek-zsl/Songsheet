using System.Text.Json;

namespace Songsheet.Core;

/// <summary>Where Songsheet keeps things. SONGSHEET_HOME moves all of it somewhere else, so that tests never touch real songs.</summary>
public static class Places
{
    private sealed record Settings(string? Songs);

    private static string? Test => Environment.GetEnvironmentVariable("SONGSHEET_HOME") is { Length: > 0 } home ? Path.GetFullPath(home) : null;

    public static string Support => Test ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Songsheet");
    public static string EarlierVersions => Path.Combine(Support, "Earlier versions");
    public static string UsualSongs => Test is { } home ? Path.Combine(home, "Songs") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyMusic), "Songsheet");
    private static string SettingsFile => Path.Combine(Support, "settings.json");

    /// <summary>The songs folder. Claude and Codex can only reach songs in here, and songs that are open in the app.</summary>
    public static string Songs
    {
        get
        {
            try { return JsonSerializer.Deserialize<Settings>(File.ReadAllText(SettingsFile))?.Songs ?? UsualSongs; }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { return UsualSongs; }
        }
        set
        {
            Directory.CreateDirectory(Support);
            SongFile.Write(SettingsFile, JsonSerializer.Serialize(new Settings(value)), crlf: false);
        }
    }
}
