namespace Songsheet.Core;

/// <summary>Writes the next sound, left and right in turn. It is called on the sound system's own thread, which must never wait.</summary>
public delegate void FillSound(Span<float> leftRight);

/// <summary>What the PC plays sound through, at 44100 samples a second. It is opened once, and a new one is made after it was lost.</summary>
public interface ISoundOutput : IDisposable
{
    /// <summary>Starts to play. False if there is no output now.</summary>
    bool Open(FillSound fill);
    /// <summary>How many samples were heard since it was opened. It can be asked from any thread, and stays as it was when the output is lost.</summary>
    long Heard { get; }
    /// <summary>From 0 to 1. It may be set before the output is opened.</summary>
    float Volume { set; }
    /// <summary>The output went away or stopped by itself. It can come on any thread.</summary>
    event Action? Lost;
    /// <summary>After this, nothing asks for sound any more.</summary>
    void Close();
}
