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

    /// <summary>Windows sometimes refuses to move a folder whose files were just written, probably because another program still reads one. It lasts a moment.</summary>
    public static void MoveFolder(string made, string target, Action<string, string>? move = null)
    {
        for (var wait = 10; ; wait *= 2)
        {
            try { (move ?? Directory.Move)(made, target); return; }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException && wait <= 1280 && Directory.Exists(made) && !Path.Exists(target)) { Thread.Sleep(wait); }
        }
    }

    /// <summary>Puts a finished folder in the place of another, which is kept in <paramref name="old"/> until the new one is there.</summary>
    public static void ReplaceFolder(string made, string target, string old, Action<string, string>? move = null)
    {
        try { (move ?? Directory.Move)(target, old); } // no waiting: here it can mean that somebody has it open
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw Held(target, e); }
        try { MoveFolder(made, target, move); }
        catch
        {
            try { MoveFolder(old, target, move); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new SongError($"{Path.GetFileName(target)} could not be replaced. What was in it is safe, in {old}.", e); }
            throw;
        }
    }

    public static SongError Held(string target, Exception e) => new($"{Path.GetFileName(target)} is open in another program. Close it there, or choose another name.", e);

    /// <summary>Windows says "in use" (32, 33) or, when a file cannot be replaced, "access denied".</summary>
    public static bool IsHeld(Exception e, string target) =>
        OperatingSystem.IsWindows()
        && (e is IOException && (e.HResult & 0xFFFF) is 32 or 33 || (e is UnauthorizedAccessException && File.Exists(target) && !File.GetAttributes(target).HasFlag(FileAttributes.ReadOnly)));
}
