using System.Diagnostics;

namespace Songsheet.Core.Tests;

/// <summary>A folder of its own for one test, with SONGSHEET_HOME in it. Tests that use it run one after another.</summary>
[Collection("home")]
public abstract class Home : IDisposable
{
    protected const string Tiny = "tempo 240\nplay: a, b\n[a]\npiano: C4 E4 G4 .\n[b]\nbass: C2 - G2 .\nkick: x x x x";
    protected string Folder { get; } = SafePath.Real(Directory.CreateTempSubdirectory("songsheet-tests-").FullName);

    protected Home() => Environment.SetEnvironmentVariable("SONGSHEET_HOME", Folder);

    public virtual void Dispose()
    {
        Environment.SetEnvironmentVariable("SONGSHEET_HOME", null);
        Directory.Delete(Folder, true);
        GC.SuppressFinalize(this);
    }

    protected string At(params string[] names) => Path.Combine([Folder, .. names]);

    /// <summary>The link that everybody on Windows may make, to a folder.</summary>
    protected static void Junction(string link, string target)
    {
        using var made = Process.Start(new ProcessStartInfo("cmd.exe", $"/c mklink /J \"{link}\" \"{target}\"") { CreateNoWindow = true })!;
        made.WaitForExit();
        Assert.True(Directory.Exists(link));
    }

    /// <summary>Windows only lets some people make links.</summary>
    protected static void Link(string link, string target, bool folder = false)
    {
        try { if (folder) Directory.CreateSymbolicLink(link, target); else File.CreateSymbolicLink(link, target); }
        catch (Exception e) when (OperatingSystem.IsWindows() && e is IOException or UnauthorizedAccessException) { Assert.Skip("This PC does not allow making links: " + e.Message); }
    }
}
