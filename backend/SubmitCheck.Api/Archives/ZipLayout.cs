using System.Buffers.Binary;
using System.Text;

namespace SubmitCheck.Api.Archives;

internal static class ZipLayout
{
    private const int EndSize = 22;
    private const int CentralSize = 46;
    private const int LocalSize = 30;
    private const ushort EncryptionFlags = 0x2041;

    public static Encoding NameEncoding { get; } = new UTF8Encoding(false, true);

    // ZipArchive materializes the central directory when Entries is first accessed.
    // Count and bound the physical records before handing the ZIP to it.
    public static int Check(ReadOnlySpan<byte> bytes, int maxEntries, CancellationToken cancellation)
    {
        var end = FindEnd(bytes);
        var count = U16(bytes, end + 10);
        var start = U32(bytes, end + 16);
        var size = U32(bytes, end + 12);
        if (count == ushort.MaxValue || start == uint.MaxValue || size == uint.MaxValue ||
            (end >= 20 && U32(bytes, end - 20) == 0x07064b50))
            throw Unsupported();
        if (U16(bytes, end + 4) != 0 || U16(bytes, end + 6) != 0 || U16(bytes, end + 8) != count)
            throw Unsupported();
        if ((long)start + size != end) throw InspectionException.InvalidZip();
        if (count > maxEntries) throw EntryLimit();

        var ranges = new List<(int Start, int End)>(count);
        var position = (int)start;
        while (position < end)
        {
            cancellation.ThrowIfCancellationRequested();
            if (ranges.Count == maxEntries) throw EntryLimit();
            if (end - position < CentralSize || U32(bytes, position) != 0x02014b50)
                throw InspectionException.InvalidZip();

            var nameLength = U16(bytes, position + 28);
            var recordSize = CentralSize + nameLength + U16(bytes, position + 30) + U16(bytes, position + 32);
            if (nameLength == 0 || recordSize > end - position) throw InspectionException.InvalidZip();
            if (U16(bytes, position + 34) != 0) throw Unsupported();

            var flags = U16(bytes, position + 8);
            var method = U16(bytes, position + 10);
            var compressed = U32(bytes, position + 20);
            var expanded = U32(bytes, position + 24);
            var local = U32(bytes, position + 42);
            if ((flags & EncryptionFlags) != 0) throw Encrypted();
            if (method is not (0 or 8) || compressed == uint.MaxValue || expanded == uint.MaxValue || local == uint.MaxValue)
                throw Unsupported();

            var name = bytes.Slice(position + CentralSize, nameLength);
            var dataEnd = CheckLocal(bytes, position, (int)start, local, name, flags, method, compressed, expanded);
            ranges.Add(((int)local, dataEnd));
            position += recordSize;
        }

        if (ranges.Count != count) throw InspectionException.InvalidZip();
        ranges.Sort((left, right) => left.Start.CompareTo(right.Start));
        if (ranges.Count == 0 ? start != 0 : ranges[0].Start != 0) throw Unsupported();
        var previousEnd = 0;
        foreach (var range in ranges)
        {
            if (range.Start != previousEnd) throw InspectionException.InvalidZip();
            previousEnd = range.End;
        }
        if (previousEnd != start) throw InspectionException.InvalidZip();

        return count;
    }

    private static int CheckLocal(ReadOnlySpan<byte> bytes, int central, int directory, uint local,
        ReadOnlySpan<byte> centralName, ushort flags, ushort method, uint compressed, uint expanded)
    {
        if (local + (long)LocalSize > directory) throw InspectionException.InvalidZip();
        var header = (int)local;
        if (U32(bytes, header) != 0x04034b50) throw InspectionException.InvalidZip();
        var localFlags = U16(bytes, header + 6);
        if ((localFlags & EncryptionFlags) != 0) throw Encrypted();
        if (flags != localFlags || method != U16(bytes, header + 8)) throw InspectionException.InvalidZip();

        var nameLength = U16(bytes, header + 26);
        var data = header + LocalSize + nameLength + U16(bytes, header + 28);
        if (nameLength != centralName.Length || data + (long)compressed > directory ||
            !centralName.SequenceEqual(bytes.Slice(header + LocalSize, nameLength)))
            throw InspectionException.InvalidZip();

        try { NameEncoding.GetCharCount(centralName); }
        catch (DecoderFallbackException) { throw Unsupported(); }

        var dataEnd = data + (int)compressed;
        var crc = U32(bytes, central + 16);
        if ((flags & 8) == 0)
        {
            if (crc != U32(bytes, header + 14) || compressed != U32(bytes, header + 18) || expanded != U32(bytes, header + 22))
                throw InspectionException.InvalidZip();
            return dataEnd;
        }

        // Streamed ZIP writers can put CRC and sizes in a descriptor after the data.
        if (MatchesDescriptor(bytes, dataEnd, directory, crc, compressed, expanded)) return dataEnd + 12;
        if (directory - dataEnd >= 16 && U32(bytes, dataEnd) == 0x08074b50 &&
            MatchesDescriptor(bytes, dataEnd + 4, directory, crc, compressed, expanded)) return dataEnd + 16;
        throw InspectionException.InvalidZip();
    }

    private static bool MatchesDescriptor(ReadOnlySpan<byte> bytes, int position, int directory, uint crc, uint compressed, uint expanded) =>
        directory - position >= 12 && U32(bytes, position) == crc &&
        U32(bytes, position + 4) == compressed && U32(bytes, position + 8) == expanded;

    private static int FindEnd(ReadOnlySpan<byte> bytes)
    {
        var earliest = Math.Max(0, bytes.Length - EndSize - ushort.MaxValue);
        for (var position = bytes.Length - EndSize; position >= earliest; position--)
            if (U32(bytes, position) == 0x06054b50 && position + EndSize + U16(bytes, position + 20) == bytes.Length)
                return position;
        throw InspectionException.InvalidZip();
    }

    private static ushort U16(ReadOnlySpan<byte> bytes, int offset) => BinaryPrimitives.ReadUInt16LittleEndian(bytes[offset..]);
    private static uint U32(ReadOnlySpan<byte> bytes, int offset) => BinaryPrimitives.ReadUInt32LittleEndian(bytes[offset..]);
    private static InspectionException Unsupported() => new("unsupported_zip", "Use a standard ZIP with UTF-8 names and stored or Deflate-compressed entries.");
    private static InspectionException Encrypted() => new("encrypted_zip", "Password-protected ZIPs cannot be inspected. Upload an unencrypted ZIP.");
    private static InspectionException EntryLimit() => InspectionException.Limit("The ZIP contains too many entries.");
}
