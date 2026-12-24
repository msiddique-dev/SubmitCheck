using System.Buffers;
using System.IO.Compression;
using System.IO.Hashing;
using System.Security.Cryptography;
using Microsoft.Extensions.Options;

namespace SubmitCheck.Api.Archives;

internal sealed class ArchiveInspector(IOptions<ArchiveLimits> options) : IDisposable
{
    private readonly ArchiveLimits limits = options.Value;
    public SemaphoreSlim Slots { get; } = new(options.Value.MaxConcurrentInspections);

    private static readonly HashSet<string> NestedExtensions = new(StringComparer.Ordinal)
    {
        ".zip", ".7z", ".rar", ".tar", ".gz", ".tgz", ".bz2", ".xz", ".jar", ".war", ".ear", ".cab", ".iso"
    };

    public async Task<ArchiveInspection> InspectAsync(string name, MemoryStream input, CancellationToken cancellation)
    {
        try
        {
            var count = ZipLayout.Check(input.GetBuffer().AsSpan(0, (int)input.Length), limits.MaxEntries, cancellation);
            using var archive = new ZipArchive(input, ZipArchiveMode.Read, leaveOpen: true, ZipLayout.NameEncoding);
            if (archive.Entries.Count != count) throw InspectionException.InvalidZip();
            return await InspectEntriesAsync(name, input.Length, archive, cancellation);
        }
        catch (Exception error) when (error is InvalidDataException or NotSupportedException or IOException)
        {
            throw InspectionException.InvalidZip();
        }
    }

    private async Task<ArchiveInspection> InspectEntriesAsync(string name, long archiveBytes, ZipArchive archive, CancellationToken cancellation)
    {
        var tree = new Dictionary<string, InspectedEntry>(StringComparer.OrdinalIgnoreCase);
        var storedPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var filesByContent = new Dictionary<(long Size, string Digest), List<string>>();
        var warnings = new List<InspectionWarning>();
        var emptyFiles = new List<string>();
        long expanded = 0;
        var fileCount = 0;

        var buffer = ArrayPool<byte>.Shared.Rent(32 * 1024);
        try
        {
            foreach (var entry in archive.Entries)
            {
                cancellation.ThrowIfCancellationRequested();
                var directory = IsDirectory(entry);
                var parts = ArchivePaths.Split(entry.FullName, directory, limits.MaxFolderDepth);
                var path = string.Join('/', parts);
                var key = path.Normalize();
                if (!storedPaths.Add(key)) throw DuplicatePath();
                AddParentFolders(tree, parts);
                if (tree.TryGetValue(key, out var existing) && (!directory || !existing.IsDirectory || existing.Path != path))
                    throw DuplicatePath();

                var (bytes, digest) = await ReadEntryAsync(entry, directory, buffer, expanded, cancellation);
                if (directory)
                {
                    AddNode(tree, new(path, parts[^1], null, 0, true, false, false));
                    continue;
                }

                var extension = ArchivePaths.Extension(parts[^1]);
                var nested = extension is not null && NestedExtensions.Contains(extension);
                AddNode(tree, new(path, parts[^1], extension, bytes, false, bytes == 0, nested));
                expanded += bytes;
                fileCount++;
                if (bytes == 0) emptyFiles.Add(path);
                if (nested) warnings.Add(new("nested_archive", "Nested archive listed without opening its contents.", path));

                var contentKey = (bytes, digest!);
                if (!filesByContent.TryGetValue(contentKey, out var matchingPaths))
                    filesByContent.Add(contentKey, matchingPaths = []);
                matchingPaths.Add(path);
            }
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(buffer, clearArray: true);
        }

        if (fileCount == 0) warnings.Add(new("no_files", "This ZIP contains no regular files."));

        var duplicates = new List<DuplicateGroup>();
        foreach (var paths in filesByContent.Values.Where(paths => paths.Count > 1))
        {
            var groupId = $"duplicate-{duplicates.Count + 1}";
            duplicates.Add(new(groupId, paths));
            foreach (var path in paths)
            {
                var key = path.Normalize();
                tree[key] = tree[key] with { DuplicateGroupId = groupId };
            }
        }

        var entries = tree.Values.OrderBy(entry => entry.Path, StringComparer.OrdinalIgnoreCase).ToArray();
        var extensions = entries.Where(entry => !entry.IsDirectory).GroupBy(entry => entry.Extension)
            .Select(group => new ExtensionSummary(group.Key, group.Count()))
            .OrderByDescending(item => item.FileCount).ThenBy(item => item.Extension, StringComparer.Ordinal).ToArray();

        return new(name, archiveBytes, fileCount, entries.Length - fileCount, expanded, extensions, entries, emptyFiles, duplicates, warnings);
    }

    private async Task<(long Bytes, string? Digest)> ReadEntryAsync(ZipArchiveEntry entry, bool directory,
        byte[] buffer, long expanded, CancellationToken cancellation)
    {
        if (directory && entry.Length != 0) throw InspectionException.InvalidZip();
        CheckExpandedSize(entry.Length, expanded);

        var crc = new Crc32();
        using var hash = directory ? null : IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        await using var content = entry.Open();
        long bytes = 0;
        int count;
        while ((count = await content.ReadAsync(buffer.AsMemory(), cancellation)) != 0)
        {
            bytes += count;
            CheckExpandedSize(bytes, expanded);
            if (bytes > entry.Length) throw InspectionException.InvalidZip();
            crc.Append(buffer.AsSpan(0, count));
            hash?.AppendData(buffer.AsSpan(0, count));
        }

        if (bytes != entry.Length || crc.GetCurrentHashAsUInt32() != entry.Crc32) throw InspectionException.InvalidZip();
        return (bytes, hash is null ? null : Convert.ToHexString(hash.GetHashAndReset()));
    }

    private void CheckExpandedSize(long fileBytes, long expanded)
    {
        if (fileBytes > limits.MaxFileBytes) throw InspectionException.Limit("A file expands beyond the per-file inspection limit.");
        if (fileBytes > limits.MaxExpandedBytes - expanded) throw InspectionException.Limit("The ZIP expands beyond the total inspection limit.");
    }

    private void AddParentFolders(Dictionary<string, InspectedEntry> tree, string[] parts)
    {
        var path = "";
        foreach (var part in parts.AsSpan(0, parts.Length - 1))
        {
            path = path.Length == 0 ? part : $"{path}/{part}";
            if (tree.TryGetValue(path.Normalize(), out var existing))
            {
                if (!existing.IsDirectory || existing.Path != path) throw DuplicatePath();
            }
            else AddNode(tree, new(path, part, null, 0, true, false, false));
        }
    }

    private void AddNode(Dictionary<string, InspectedEntry> tree, InspectedEntry entry)
    {
        var key = entry.Path.Normalize();
        if (tree.Count >= limits.MaxTreeNodes && !tree.ContainsKey(key))
            throw InspectionException.Limit("The ZIP contains too many file and folder paths.");
        tree[key] = entry;
    }

    private static bool IsDirectory(ZipArchiveEntry entry)
    {
        var attributes = entry.ExternalAttributes;
        var unixType = (attributes >> 16) & 0xf000;
        var directory = entry.FullName.EndsWith('/') || unixType == 0x4000 || (attributes & 0x10) != 0;
        if (unixType is not (0 or 0x4000 or 0x8000) || (attributes & 0x408) != 0 || (directory && unixType == 0x8000))
            throw new InspectionException("unsupported_entry", "The ZIP contains an unsupported entry type. Include only regular files and folders.");
        return directory;
    }

    private static InspectionException DuplicatePath() =>
        new("duplicate_path", "The ZIP contains duplicate or ambiguous entry paths. Rename the conflicting entries and create a new ZIP.");

    public void Dispose() => Slots.Dispose();
}
