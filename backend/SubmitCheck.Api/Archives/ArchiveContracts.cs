using System.ComponentModel.DataAnnotations;

namespace SubmitCheck.Api.Archives;

public sealed class ArchiveLimits
{
    [Range(1, 28 * 1024 * 1024)] public int MaxUploadBytes { get; init; } = 20 * 1024 * 1024;
    [Range(1, 512 * 1024 * 1024)] public int MaxExpandedBytes { get; init; } = 100 * 1024 * 1024;
    [Range(1, 128 * 1024 * 1024)] public int MaxFileBytes { get; init; } = 20 * 1024 * 1024;
    [Range(1, 10_000)] public int MaxEntries { get; init; } = 1_000;
    [Range(1, 40)] public int MaxFolderDepth { get; init; } = 20;
    [Range(1, 10_000)] public int MaxTreeNodes { get; init; } = 4_000;
    [Range(1, 4)] public int MaxConcurrentInspections { get; init; } = 2;
    [Range(1, 120)] public int TimeoutSeconds { get; init; } = 45;
}

internal sealed record InspectedEntry(
    string Path, string Filename, string? Extension, long SizeBytes,
    bool IsDirectory, bool IsEmpty, bool IsNestedArchive, string? DuplicateGroupId = null);

internal sealed record ExtensionSummary(string? Extension, int FileCount);
internal sealed record DuplicateGroup(string Id, IReadOnlyList<string> Paths);
internal sealed record InspectionWarning(string Code, string Message, string? Path = null);

internal sealed record ArchiveInspection(
    string ArchiveName, long ArchiveSizeBytes, int FileCount, int FolderCount, long ExpandedBytes,
    IReadOnlyList<ExtensionSummary> Extensions, IReadOnlyList<InspectedEntry> Entries,
    IReadOnlyList<string> EmptyFiles, IReadOnlyList<DuplicateGroup> DuplicateGroups,
    IReadOnlyList<InspectionWarning> Warnings);

internal sealed class InspectionException(string code, string message, int status = 400) : Exception(message)
{
    public string Code { get; } = code;
    public int Status { get; } = status;

    public static InspectionException InvalidZip() => new("invalid_zip", "The ZIP is invalid or contains damaged data. Create a new ZIP and try again.");
    public static InspectionException Limit(string message) => new("inspection_limit", message, 413);
}
