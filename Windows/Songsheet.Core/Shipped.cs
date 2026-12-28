using System.Text;

namespace Songsheet.Core;

/// <summary>Files that come with the app: the engine, the starters and the language guide. They lie beside the program.</summary>
public static class Shipped
{
    public static string PathOf(string name) => Path.Combine(AppContext.BaseDirectory, name.Replace('/', Path.DirectorySeparatorChar));

    public static string Text(string name)
    {
        try { return File.ReadAllText(PathOf(name), Encoding.UTF8); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new SongError($"Songsheet is not complete: {name} is missing. Install it again.", e);
        }
    }

    /// <summary>Noctave, explained. The same text is in docs/NOCTAVE.md, in the Help menu and behind the MCP guide tool.</summary>
    public static string Guide() => Text("NOCTAVE.md");
}
