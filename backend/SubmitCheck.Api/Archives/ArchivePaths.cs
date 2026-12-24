using System.Globalization;
using System.Text;

namespace SubmitCheck.Api.Archives;

internal static class ArchivePaths
{
    public static bool IsSafeSegment(string name)
    {
        if (name.Length is 0 or > 255 || name != name.Trim() || name.EndsWith('.') ||
            name.IndexOfAny(['<', '>', ':', '"', '/', '\\', '|', '?', '*']) >= 0)
            return false;

        foreach (var rune in name.EnumerateRunes())
        {
            if (Rune.GetUnicodeCategory(rune) is UnicodeCategory.Control or UnicodeCategory.Format or
                UnicodeCategory.LineSeparator or UnicodeCategory.ParagraphSeparator || rune == Rune.ReplacementChar)
                return false;
        }

        var stem = name.Split('.', 2)[0].TrimEnd().ToUpperInvariant();
        if (stem is "CON" or "PRN" or "AUX" or "NUL" or "CONIN$" or "CONOUT$") return false;
        return !(stem.Length == 4 && (stem.StartsWith("COM", StringComparison.Ordinal) || stem.StartsWith("LPT", StringComparison.Ordinal)) &&
            "123456789¹²³".Contains(stem[3]));
    }

    public static string[] Split(string name, bool directory, int maxDepth)
    {
        if (name.Length > 1024) throw InvalidPath();
        var parts = (directory && name.EndsWith('/') ? name[..^1] : name).Split('/');
        if (parts.Any(part => !IsSafeSegment(part))) throw InvalidPath();
        if (parts.Length - (directory ? 0 : 1) > maxDepth)
            throw InspectionException.Limit("The ZIP contains folders nested too deeply.");
        return parts;
    }

    public static string? Extension(string filename)
    {
        var dot = filename.LastIndexOf('.');
        return dot > 0 ? filename[dot..].ToLowerInvariant() : null;
    }

    private static InspectionException InvalidPath() => new("unsafe_path", "The ZIP contains an unsafe or invalid entry path. Rename or remove the entry and create a new ZIP.");
}
