namespace Songsheet.Core;

internal static class FileWork
{
    public const string Full = "There is not enough room on the disk.";

    /// <summary>112 and 39 on Windows, 28 elsewhere.</summary>
    public static bool IsFull(IOException e) => OperatingSystem.IsWindows() ? (e.HResult & 0xFFFF) is 112 or 39 : e.HResult == 28;

    /// <summary>Puts a finished file in its place. If that does not work, what was there is still there.</summary>
    public static void Replace(string made, string target)
    {
        try { File.Move(made, target, overwrite: true); }
        catch (Exception e) when (IsHeld(e, target)) { throw Held(target, e); }
    }

    public static SongError Held(string target, Exception e) => new($"{Path.GetFileName(target)} is open in another program. Close it there, or choose another name.", e);

    /// <summary>Windows says "in use" (32, 33) or, when a file cannot be replaced, "access denied".</summary>
    public static bool IsHeld(Exception e, string target) =>
        OperatingSystem.IsWindows()
        && (e is IOException && (e.HResult & 0xFFFF) is 32 or 33 || (e is UnauthorizedAccessException && File.Exists(target) && !File.GetAttributes(target).HasFlag(FileAttributes.ReadOnly)));
}
