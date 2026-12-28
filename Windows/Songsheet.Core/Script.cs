using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;

namespace Songsheet.Core;

/// <summary>
/// One JavaScript world with a few of the engine's files in it. Use it from one thread at a time.
/// Everything the engine is given is made inside JavaScript: it asks for keys and lengths, which .NET objects do not show.
/// </summary>
public sealed class Script : IDisposable
{
    private readonly V8ScriptEngine engine;
    private readonly ScriptObject makeObject, makeArray, makeFloats, makeBytes;

    public ScriptObject Root { get; }

    public Script(string[] files, string root)
    {
        engine = new V8ScriptEngine(V8ScriptEngineFlags.DisableGlobalMembers);
        try
        {
            foreach (var file in files) engine.Execute(new DocumentInfo(file + ".js"), Shipped.Text($"Engine/{file}.js"));
            makeObject = (ScriptObject)engine.Evaluate("() => ({})");
            makeArray = (ScriptObject)engine.Evaluate("(...items) => items");
            makeFloats = (ScriptObject)engine.Evaluate("(n) => new Float32Array(n)");
            makeBytes = (ScriptObject)engine.Evaluate("(n) => new Uint8Array(n)");
            Root = engine.Evaluate(root + "()") as ScriptObject ?? throw new SongError("The sound engine could not start. ");
        }
        catch (Exception e)
        {
            engine.Dispose();
            if (e is SongError) throw;
            throw new SongError("The sound engine could not start. " + e.Message, e);
        }
    }

    public void Dispose() => engine.Dispose();

    /// <summary>Gives null for null and for undefined.</summary>
    public object? Call(ScriptObject target, string method, params object?[] arguments) => Asked(() => target.InvokeMethod(method, arguments));

    internal object? Evaluate(string function, params object?[] arguments) => Asked(() => ((ScriptObject)engine.Evaluate(function)).Invoke(false, arguments));

    private static object? Asked(Func<object?> ask)
    {
        try { return ask() is var answer && answer is Undefined or VoidResult ? null : answer; }
        catch (Exception e) when (e is IScriptEngineException or MissingMemberException) { throw new SongError("The sound engine stopped: " + e.Message, e); }
    }

    public float[] Floats(object? value) => Read<float>(value);
    public double[] Doubles(object? value) => Read<double>(value);
    public int[] Ints(object? value) => Read<int>(value);
    public byte[] Bytes(object? value) => Read<byte>(value);

    private static T[] Read<T>(object? value) where T : unmanaged =>
        value is ITypedArray<T> array ? array.ToArray() : throw new SongError("The sound engine gave no answer.");

    public ScriptObject Object() => (ScriptObject)makeObject.Invoke(false);
    public ScriptObject Array(params object?[] items) => (ScriptObject)makeArray.Invoke(false, items);
    public object Floats32(float[] values) => Fill(makeFloats, values);
    public object Bytes8(byte[] values) => Fill(makeBytes, values);

    private static object Fill<T>(ScriptObject make, T[] values) where T : unmanaged
    {
        var array = make.Invoke(false, values.Length);
        if (values.Length > 0) ((ITypedArray<T>)array).Write(values, 0, (ulong)values.Length, 0);
        return array;
    }
}
