namespace Songsheet.Core;

/// <summary>Something that went wrong, in words that can be shown to a person.</summary>
public sealed class SongError(string message, Exception? inner = null) : Exception(message, inner);
