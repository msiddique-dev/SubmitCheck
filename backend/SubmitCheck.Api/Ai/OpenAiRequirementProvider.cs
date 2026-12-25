using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace SubmitCheck.Api.Ai;

public interface IAiRequirementProvider
{
    Task<string> ExtractAsync(AiSource source, CancellationToken cancellation);
}

public sealed class AiProviderException(string code) : Exception
{
    public string Code { get; } = code;
}

public sealed class AiExtractionOptions
{
    public bool Enabled { get; set; }
    public string Model { get; set; } = "";
    public string ApiKey { get; set; } = "";
    public string AccessToken { get; set; } = "";

    public bool Available => Enabled && !string.IsNullOrWhiteSpace(Model) &&
        !string.IsNullOrWhiteSpace(ApiKey) && AccessToken.Length is >= 24 and <= 256 &&
        AccessToken.All(character => character is >= '!' and <= '~') && AccessToken != ApiKey;
}

public sealed class OpenAiRequirementProvider(HttpClient client, IOptions<AiExtractionOptions> settings) : IAiRequirementProvider
{
    public async Task<string> ExtractAsync(AiSource source, CancellationToken cancellation)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.openai.com/v1/responses");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.Value.ApiKey);
        request.Content = JsonContent.Create(new
        {
            model = settings.Value.Model,
            instructions = AiContract.Instructions,
            input = JsonSerializer.Serialize(source, AiContract.SourceJsonOptions),
            text = new { format = new { type = "json_schema", name = "submitcheck_requirements_v1", strict = true, schema = AiContract.Schema } },
            max_output_tokens = 4000,
            store = false,
        });
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellation);
        if (!response.IsSuccessStatusCode)
        {
            throw new AiProviderException(response.StatusCode switch
            {
                HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => "provider_credentials",
                HttpStatusCode.TooManyRequests => "provider_rate_limit",
                _ => "provider_error",
            });
        }

        await using var stream = await response.Content.ReadAsStreamAsync(cancellation);
        var body = await AiContract.ReadBoundedAsync(stream, AiContract.MaxProviderBytes, cancellation)
            ?? throw new AiProviderException("invalid_output");
        try
        {
            using var parsed = JsonDocument.Parse(body, new JsonDocumentOptions { MaxDepth = 32 });
            var root = parsed.RootElement;
            var status = root.GetProperty("status").GetString();
            if (status != "completed") throw new AiProviderException(status == "incomplete" ? "incomplete" : "provider_error");
            var messages = root.GetProperty("output").EnumerateArray()
                .Where(item => item.GetProperty("type").GetString() == "message")
                .SelectMany(item => item.GetProperty("content").EnumerateArray())
                .ToArray();
            if (messages.Any(message => message.GetProperty("type").GetString() == "refusal"))
                throw new AiProviderException("refusal");
            if (messages.Length != 1 || messages[0].GetProperty("type").GetString() != "output_text")
                throw new AiProviderException("invalid_output");
            var text = messages[0].GetProperty("text").GetString();
            return text is not null && Encoding.UTF8.GetByteCount(text) <= AiContract.MaxOutputBytes
                ? text : throw new AiProviderException("invalid_output");
        }
        catch (Exception exception) when (exception is JsonException or InvalidOperationException or KeyNotFoundException)
        {
            throw new AiProviderException("invalid_output");
        }
    }
}
