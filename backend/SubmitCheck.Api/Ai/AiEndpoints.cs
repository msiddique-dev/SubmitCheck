using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace SubmitCheck.Api.Ai;

internal static class AiEndpoints
{
    public static void AddAiExtraction(this IServiceCollection services)
    {
        services.AddOptions<AiExtractionOptions>().BindConfiguration("AiExtraction");
        services.AddHttpClient<IAiRequirementProvider, OpenAiRequirementProvider>(client =>
            client.Timeout = Timeout.InfiniteTimeSpan)
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false })
            .RemoveAllLoggers();
        services.AddSingleton<AiQuota>();
    }

    public static void MapAiExtraction(this WebApplication app)
    {
        app.MapGet("/api/documents/ai/status", (HttpContext context, IOptions<AiExtractionOptions> options) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            return Results.Ok(new { available = options.Value.Available });
        });
        app.MapPost("/api/documents/ai/extract", ExtractAsync);
    }

    private static async Task<IResult> ExtractAsync(HttpContext context, IOptions<AiExtractionOptions> options,
        AiQuota quota, IAiRequirementProvider provider)
    {
        context.Response.Headers.CacheControl = "no-store";
        var settings = options.Value;
        if (!settings.Available) return Error(503, "unavailable", "Direct AI analysis is unavailable.");
        var header = context.Request.Headers.Authorization.ToString();
        if (header.Length is < 7 or > 263 || !header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ||
            !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(header[7..]), Encoding.UTF8.GetBytes(settings.AccessToken)))
            return Error(401, "access_required", "A valid server access code is required.");

        if (!context.Request.HasJsonContentType()) return Error(415, "json_required", "Send a JSON request.");
        if (context.Request.ContentLength > AiContract.MaxRequestBytes)
            return Error(413, "request_too_large", "The AI request exceeds the size limit.");
        if (!quota.TryReserve()) return Error(429, "usage_limit", "Direct AI is busy or has reached its usage limit.");

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
        deadline.CancelAfter(TimeSpan.FromSeconds(25));
        try
        {
            var bytes = await AiContract.ReadBoundedAsync(context.Request.Body, AiContract.MaxRequestBytes, deadline.Token);
            if (bytes is null) return Error(413, "request_too_large", "The AI request exceeds the size limit.");
            AiRequest? input;
            try { input = JsonSerializer.Deserialize<AiRequest>(bytes, AiContract.JsonOptions); }
            catch (JsonException) { return Error(400, "invalid_request", "The AI request is invalid."); }

            if (input is not { Consent: true } || !AiContract.IsValid(input.Source))
                return Error(400, "invalid_request", "Provide valid extracted pages and explicitly allow sharing them.");

            if (!quota.TryCharge()) return Error(429, "usage_limit", "Direct AI is busy or has reached its usage limit.");
            var reply = await provider.ExtractAsync(input.Source, deadline.Token);
            if (reply.Length > AiContract.MaxOutputBytes || Encoding.UTF8.GetByteCount(reply) > AiContract.MaxOutputBytes)
                throw new AiProviderException("invalid_output");
            try
            {
                using var document = JsonDocument.Parse(reply, new JsonDocumentOptions { MaxDepth = 24 });
                if (!AiContract.HasValidEvidence(document.RootElement, input.Source))
                    throw new AiProviderException("invalid_output");
            }
            catch (Exception exception) when (exception is JsonException or ArgumentException)
            {
                throw new AiProviderException("invalid_output");
            }
            return Results.Text(reply, "application/json", Encoding.UTF8);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            return Results.Empty;
        }
        catch (OperationCanceledException)
        {
            return Error(504, "timeout", "Direct AI analysis timed out.");
        }
        catch (AiProviderException error)
        {
            return error.Code switch
            {
                "provider_rate_limit" => Error(429, error.Code, "The AI provider is rate limited."),
                "provider_credentials" => Error(502, error.Code, "The AI provider rejected the server credentials."),
                "refusal" => Error(422, error.Code, "The AI provider declined to analyze these instructions."),
                "incomplete" => Error(502, error.Code, "The AI provider returned an incomplete response."),
                "invalid_output" => Error(502, error.Code, "The provider response failed the contract or evidence checks."),
                _ => Error(502, "provider_error", "The AI provider could not complete this analysis."),
            };
        }
        catch (Exception exception) when (exception is HttpRequestException or IOException or ArgumentException or InvalidOperationException)
        {
            return Error(502, "provider_error", "The AI provider could not complete this analysis.");
        }
        finally
        {
            quota.Exit();
        }
    }

    private static IResult Error(int status, string code, string message) =>
        Results.Json(new { code, message }, statusCode: status);
}

internal sealed class AiQuota
{
    private readonly object gate = new();
    private long minute;
    private long day;
    private int minuteCount;
    private int dayCount;
    private bool active;

    public bool TryReserve()
    {
        lock (gate)
        {
            if (active) return false;
            active = true;
            return true;
        }
    }

    public bool TryCharge()
    {
        lock (gate)
        {
            var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            if (minute != now / 60) { minute = now / 60; minuteCount = 0; }
            if (day != now / 86400) { day = now / 86400; dayCount = 0; }
            if (minuteCount >= 4 || dayCount >= 40) return false;
            minuteCount++;
            dayCount++;
            return true;
        }
    }

    public void Exit()
    {
        lock (gate) active = false;
    }
}
