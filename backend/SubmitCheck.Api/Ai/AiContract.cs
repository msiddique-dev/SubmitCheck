using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace SubmitCheck.Api.Ai;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record AiPage(int Number, string Text);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record AiSource(string DocumentId, AiPage[] Pages);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record AiRequest(AiSource Source, bool Consent);

internal static class AiContract
{
    public const int MaxSourceBytes = 48 * 1024;
    public const int MaxRequestBytes = 64 * 1024;
    public const int MaxOutputBytes = 64 * 1024;
    public const int MaxProviderBytes = 256 * 1024;
    public static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = false,
        NumberHandling = JsonNumberHandling.Strict,
        MaxDepth = 24,
    };
    // Preserve literal Unicode in the model's data JSON. This JSON is never embedded in HTML.
    public static readonly JsonSerializerOptions SourceJsonOptions = new(JsonOptions)
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };
    public static readonly JsonElement Schema = JsonSerializer.Deserialize<JsonElement>(ReadResource("AiContract"));
    public static readonly string Instructions = ReadResource("AiPrompt");

    private static string ReadResource(string name)
    {
        using var stream = typeof(AiContract).Assembly.GetManifestResourceStream(name)!;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    public static bool IsValid(AiSource? source) =>
        source is { Pages.Length: > 0 and <= 100 } &&
        Guid.TryParseExact(source.DocumentId, "D", out _) &&
        source.Pages.All(page => page is { Number: > 0 and <= 100, Text: not null } &&
            !string.IsNullOrWhiteSpace(page.Text)) &&
        source.Pages.Select(page => page.Number).Distinct().Count() == source.Pages.Length &&
        JsonSerializer.SerializeToUtf8Bytes(source, SourceJsonOptions).Length <= MaxSourceBytes;

    public static bool HasValidEvidence(JsonElement reply, AiSource source)
    {
        if (!Matches(reply, Schema) || reply.GetProperty("documentId").GetString() != source.DocumentId) return false;
        var pages = source.Pages.ToDictionary(page => page.Number, page => Normalize(page.Text));
        var evidence = reply.GetProperty("proposedRules").EnumerateArray()
            .Concat(reply.GetProperty("unresolvedInstructions").EnumerateArray());
        foreach (var item in evidence)
        {
            var excerpt = item.GetProperty("excerpt").GetString()!;
            var explanation = item.GetProperty("explanation").GetString()!;
            if (excerpt.Length > 800 || explanation.Length > 800 || string.IsNullOrWhiteSpace(explanation) ||
                !item.GetProperty("page").TryGetInt32(out var number) || !pages.TryGetValue(number, out var page)) return false;
            var normalized = Normalize(excerpt);
            if (normalized.Length == 0 || !page.Contains(normalized, StringComparison.Ordinal)) return false;
            if (item.TryGetProperty("config", out var config) && config.EnumerateObject().Any(property =>
                property.Value.ValueKind == JsonValueKind.String && property.Value.GetString()!.Length > 255)) return false;
        }
        return true;
    }

    private static string Normalize(string text) =>
        Regex.Replace(text.Normalize(), @"[\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+", " ").Trim(' ');

    private static bool Matches(JsonElement value, JsonElement schema)
    {
        if (schema.TryGetProperty("anyOf", out var variants))
            return variants.EnumerateArray().Any(variant => Matches(value, variant));
        if (schema.TryGetProperty("enum", out var allowed) &&
            !allowed.EnumerateArray().Any(option => JsonElement.DeepEquals(option, value))) return false;
        return schema.GetProperty("type").GetString() switch
        {
            "string" => value.ValueKind == JsonValueKind.String,
            "integer" => value.ValueKind == JsonValueKind.Number && value.TryGetInt64(out var integer) &&
                integer is >= 0 and <= 9_007_199_254_740_991,
            "array" => value.ValueKind == JsonValueKind.Array && value.GetArrayLength() <= 40 &&
                value.EnumerateArray().All(item => Matches(item, schema.GetProperty("items"))),
            "object" => HasFields(value, schema.GetProperty("properties")),
            _ => false,
        };
    }

    private static bool HasFields(JsonElement value, JsonElement fields)
    {
        if (value.ValueKind != JsonValueKind.Object) return false;
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in value.EnumerateObject())
        {
            if (!seen.Add(property.Name) || !fields.TryGetProperty(property.Name, out var field) ||
                !Matches(property.Value, field)) return false;
        }
        return seen.Count == fields.EnumerateObject().Count();
    }

    public static async Task<byte[]?> ReadBoundedAsync(Stream stream, int limit, CancellationToken cancellation)
    {
        using var output = new MemoryStream();
        var buffer = new byte[8192];
        int count;
        while ((count = await stream.ReadAsync(buffer, cancellation)) != 0)
        {
            if (output.Length + count > limit) return null;
            output.Write(buffer, 0, count);
        }
        return output.ToArray();
    }
}
