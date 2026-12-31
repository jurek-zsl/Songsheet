using System.Buffers.Binary;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace Songsheet.Core;

/// <summary>Numbers in a file, lowest byte first. Reading past the end is an error, never a crash.</summary>
internal readonly record struct ByteTable(byte[] Data)
{
    private ReadOnlySpan<byte> Cut(int at, int count) =>
        at >= 0 && count >= 0 && at <= Data.Length - count ? Data.AsSpan(at, count) : throw new SongError("this SoundFont is damaged.");
    public int U8(int at) => Cut(at, 1)[0];
    public int U16(int at) => BinaryPrimitives.ReadUInt16LittleEndian(Cut(at, 2));
    public int I16(int at) => BinaryPrimitives.ReadInt16LittleEndian(Cut(at, 2));
    public long U32(int at) => BinaryPrimitives.ReadUInt32LittleEndian(Cut(at, 4));
    public string Word(int at, int count)
    {
        var bytes = Cut(at, count);
        var end = bytes.IndexOf((byte)0);
        return Encoding.UTF8.GetString(end < 0 ? bytes : bytes[..end]).Trim();
    }
}

/// <summary>A .sf2 file. The recordings stay on the disk until an instrument needs them, because these files can be very large.</summary>
internal sealed class SoundFont : IDisposable
{
    private const int MostTable = 64_000_000, MostZones = 65_536;
    private readonly SafeFileHandle file;
    private readonly long length;
    private readonly Dictionary<string, (long From, long To)> places = [];
    private readonly Dictionary<string, ByteTable> tables = [];

    private sealed record Preset(string Name, int Program, int Bank, int Row);

    public SoundFont(string path)
    {
        file = File.OpenHandle(path);
        try
        {
            length = RandomAccess.GetLength(file);
            if (length >= 4_000_000_000) throw new SongError($"there is no file at {Path.GetFileName(path)}.");
            if (length <= 12 || Load(0, 12) is var head && (head.Word(0, 4) != "RIFF" || head.Word(8, 4) != "sfbk")) throw new SongError("this is not a SoundFont.");
            Look(12, length, 0);
            foreach (var part in new[] { "phdr", "pbag", "pgen", "inst", "ibag", "igen", "shdr", "smpl" })
            {
                if (!places.TryGetValue(part, out var place)) throw new SongError($"this SoundFont is damaged: its {part} part is missing.");
                if (part != "smpl") tables[part] = Load(place.From, place.To - place.From);
            }
        }
        catch { file.Dispose(); throw; }
    }

    public void Dispose() => file.Dispose();

    private ByteTable Load(long from, long count)
    {
        if (count is < 0 or > MostTable) throw new SongError("this SoundFont is damaged.");
        var bytes = new byte[count];
        Fill(from, bytes);
        return new(bytes);
    }

    private void Fill(long from, Span<byte> bytes)
    {
        for (int done = 0, got; done < bytes.Length; done += got)
            if ((got = RandomAccess.Read(file, bytes[done..], from + done)) == 0) throw new SongError("this SoundFont is damaged.");
    }

    private int pieces;

    private void Look(long at, long to, int deep)
    {
        while (at + 8 <= to)
        {
            if (++pieces > 1000) throw new SongError("this SoundFont is damaged."); // a real one has about thirty
            var head = Load(at, 8);
            var name = head.Word(0, 4);
            long size = head.U32(4), body = at + 8, end = Math.Min(to, body + size);
            if (name == "LIST" && deep < 2 && body + 4 <= end) Look(body + 4, end, deep + 1);
            else places.TryAdd(name, (body, end));
            at = body + size + size % 2;
        }
    }

    private int Rows(string name, int size) => tables[name].Data.Length / size;
    private int At(string name, int size, int row) => row >= 0 && row < Rows(name, size) ? row * size : throw new SongError("this SoundFont is damaged.");

    private Preset Choose(string choice)
    {
        var heads = tables["phdr"];
        Preset[] all = [.. Enumerable.Range(0, Math.Max(0, Rows("phdr", 38) - 1))
            .Select(row => new Preset(heads.Word(row * 38, 20), heads.U16(row * 38 + 20), heads.U16(row * 38 + 22), row))
            .OrderBy(p => p.Bank).ThenBy(p => p.Program)];
        if (all.Length == 0) throw new SongError("this SoundFont has no sounds in it.");
        if (choice.Length == 0) return all[0];
        if (all.FirstOrDefault(p => p.Name.Equals(choice, StringComparison.OrdinalIgnoreCase)) is { } same) return same;
        int?[] numbers = [.. choice.Split(':', StringSplitOptions.RemoveEmptyEntries).Select(Sfz.Whole)];
        if (numbers.Length is 1 or 2 && numbers.All(n => n is not null)
            && all.FirstOrDefault(p => p.Program == numbers[^1] && p.Bank == (numbers.Length == 2 ? numbers[0] : 0)) is { } numbered) return numbered;
        if (all.FirstOrDefault(p => p.Name.Contains(choice, StringComparison.OrdinalIgnoreCase)) is { } part) return part;
        var some = string.Join(", ", all.Take(12).Select(p => $"{(p.Bank == 0 ? "" : p.Bank + ":")}{p.Program} {p.Name}"));
        throw new SongError($"there is no sound \"{choice}\" in it. It has {all.Length}: {some}{(all.Length > 12 ? " and more" : "")}.");
    }

    /// <summary>The settings of the zones of one preset or instrument. The first zone counts for all if it does not lead anywhere.</summary>
    private List<Dictionary<int, int>> Zones(string bags, string gens, int from, int to, int leads)
    {
        Dictionary<int, int> all = [];
        List<Dictionary<int, int>> made = [];
        if (from > to || to - from >= 4096) throw new SongError("this SoundFont is damaged.");
        for (var bag = from; bag < to; bag++)
        {
            int a = tables[bags].U16(At(bags, 4, bag)), b = tables[bags].U16(At(bags, 4, bag + 1));
            if (a > b || b - a >= 1024) throw new SongError("this SoundFont is damaged.");
            Dictionary<int, int> set = [];
            for (var gen = a; gen < b; gen++)
            {
                int row = At(gens, 4, gen), kind = tables[gens].U16(row);
                set[kind] = kind is 43 or 44 || kind == leads ? tables[gens].U16(row + 2) : tables[gens].I16(row + 2);
                if (kind == leads) break;
            }
            if (!set.ContainsKey(leads)) { if (bag == from) all = set; continue; }
            foreach (var (kind, value) in all) set.TryAdd(kind, value);
            made.Add(set);
        }
        return made;
    }

    public SoundBank Instrument(string choice)
    {
        var preset = Choose(choice);
        List<Zone> zones = [];
        List<float[]> recordings = [];
        Dictionary<int, int> known = [];
        long total = 0;
        ByteTable presets = tables["phdr"], instruments = tables["inst"], heads = tables["shdr"];
        var pool = places["smpl"];

        int Recording(int id)
        {
            if (known.TryGetValue(id, out var place)) return place;
            var head = At("shdr", 46, id);
            long start = heads.U32(head + 20), end = heads.U32(head + 24);
            if (start >= end || pool.From + end * 2 > pool.To) throw new SongError("this SoundFont is damaged: a recording is not where it should be.");
            total += end - start;
            if (total > SoundBank.Most) throw new SongError(SoundBank.TooLarge);
            var raw = new short[end - start];
            Fill(pool.From + start * 2, MemoryMarshal.AsBytes(raw.AsSpan()));
            var sound = new float[raw.Length + 1];
            for (var i = 0; i < raw.Length; i++) sound[i] = raw[i] / 32768f;
            recordings.Add(sound);
            return known[id] = recordings.Count - 1;
        }

        int row = At("phdr", 38, preset.Row), next = At("phdr", 38, preset.Row + 1);
        foreach (var outer in Zones("pbag", "pgen", presets.U16(row + 24), presets.U16(next + 24), 41))
        {
            int first = At("inst", 22, outer[41]), after = At("inst", 22, outer[41] + 1);
            foreach (var inner in Zones("ibag", "igen", instruments.U16(first + 20), instruments.U16(after + 20), 53))
            {
                int id = inner[53], head = At("shdr", 46, id), kind = heads.U16(head + 44);
                if ((kind & 0x8000) != 0) continue; // a recording that was in the ROM of a sound card
                int Inner(int gen, int usual = 0) => inner.GetValueOrDefault(gen, usual);
                int Sum(int gen) => Inner(gen) + outer.GetValueOrDefault(gen);
                double Time(int gen) => Inner(gen, -12000) + outer.GetValueOrDefault(gen) is var value && value <= -12000 ? 0 : Math.Min(60, Math.Pow(2, value / 1200.0));
                (int, int) Both(int gen)
                {
                    int a = Inner(gen, 0x7f00), b = outer.GetValueOrDefault(gen, 0x7f00);
                    return (Math.Max(a & 255, b & 255), Math.Min(a >> 8, b >> 8));
                }
                var zone = new Zone();
                (zone.Low, zone.High) = Both(43);
                (zone.Soft, zone.Loud) = Both(44);
                zone.Soft = Math.Max(1, zone.Soft);
                if (zone.Low > zone.High || zone.Soft > zone.Loud) continue;
                zone.Left = zone.Right = Recording(id);
                zone.Rate = Math.Clamp(heads.U32(head + 36), 400, 192_000);
                int written = heads.U8(head + 40), off = (sbyte)heads.U8(head + 41);
                zone.Root = Inner(58, -1) is >= 0 and < 128 and var own ? own : written < 128 ? written : 60;
                zone.Cents = off + Sum(52) + 100 * Sum(51);
                zone.Track = Inner(56, 100) + outer.GetValueOrDefault(56);
                zone.Gain = Math.Pow(10, -Math.Max(0, Sum(48)) * 0.4 / 200);
                zone.Pan = Math.Clamp(Sum(17) / 500.0, -1, 1);
                if (kind is 2 or 4 && Math.Abs(zone.Pan) < 0.01) zone.Pan = kind == 4 ? -1 : 1;
                (zone.Hold, zone.Attack, zone.Decay) = (Time(35), Time(34), Time(36));
                zone.Sustain = Math.Pow(10, -Math.Clamp(Sum(37), 0, 1440) / 200.0);
                if (zone.Decay == 0 && zone.Sustain < 1) zone.Decay = 0.001;
                zone.Release = Math.Clamp(Time(38), 0.01, 8);
                zone.Loop = (Inner(54) & 3) switch { 1 => 1, 3 => 2, _ => 0 };
                long start = heads.U32(head + 20), size = heads.U32(head + 24) - start;
                long from = heads.U32(head + 28) - start + Inner(2) + 32768 * Inner(45), to = heads.U32(head + 32) - start + Inner(3) + 32768 * Inner(50);
                if (from < 0 || to > size || to < from + 2) (zone.Loop, zone.Start, zone.End) = (0, 0, 0);
                else (zone.Start, zone.End) = ((int)from, (int)to);
                zones.Add(zone);
                if (zones.Count > MostZones) throw new SongError("this SoundFont is damaged.");
            }
        }
        return zones.Count > 0 ? new(zones, recordings, preset.Name) : throw new SongError($"the sound \"{preset.Name}\" has no recordings.");
    }
}
