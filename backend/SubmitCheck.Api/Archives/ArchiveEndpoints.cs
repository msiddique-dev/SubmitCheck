using System.Buffers;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;

namespace SubmitCheck.Api.Archives;

internal static class ArchiveEndpoints
{
    public static void MapArchiveInspection(this WebApplication app)
    {
        app.MapGet("/api/archives/limits", (IOptions<ArchiveLimits> options) =>
            Results.Ok(new { maxArchiveBytes = options.Value.MaxUploadBytes }));
        app.MapPost("/api/archives/inspect", InspectAsync);
    }

    private static async Task<IResult> InspectAsync(HttpContext context, ArchiveInspector inspector, IOptions<ArchiveLimits> options,
        UploadConcurrency concurrency)
    {
        var request = context.Request;
        var limits = options.Value;
        context.Response.Headers.CacheControl = "no-store";

        var requestLimit = limits.MaxUploadBytes + 64 * 1024L;
        if (request.ContentLength > requestLimit)
            return Error("upload_too_large", "The ZIP exceeds the upload limit.", 413);
        if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } sizeFeature)
            sizeFeature.MaxRequestBodySize = Math.Min(sizeFeature.MaxRequestBodySize ?? requestLimit, requestLimit);

        if (!MediaTypeHeaderValue.TryParse(request.ContentType, out var mediaType) ||
            !mediaType.MediaType.Equals("multipart/form-data", StringComparison.OrdinalIgnoreCase))
            return Error("unsupported_upload", "Send one ZIP file as a multipart upload.", 415);
        var boundary = HeaderUtilities.RemoveQuotes(mediaType.Boundary).Value;
        if (string.IsNullOrWhiteSpace(boundary) || boundary.Length > 70)
            return Error("invalid_upload", "The upload could not be read. Select one ZIP and try again.");

        if (!concurrency.TryEnter(inspector.Slots, context.RequestAborted))
            return Error("inspection_busy", "The inspector is busy. Try again in a moment.", 503);

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
        deadline.CancelAfter(TimeSpan.FromSeconds(limits.TimeoutSeconds));
        var cancellation = deadline.Token;

        try
        {
            var reader = new MultipartReader(boundary, request.Body) { HeadersCountLimit = 8, HeadersLengthLimit = 8 * 1024 };
            var section = await reader.ReadNextSectionAsync(cancellation);
            if (section is null || !ContentDispositionHeaderValue.TryParse(section.ContentDisposition, out var disposition) ||
                !disposition.IsFileDisposition() || HeaderUtilities.RemoveQuotes(disposition.Name).Value != "archive")
                return Error("invalid_upload", "Select one ZIP file in the archive field.");

            var name = HeaderUtilities.RemoveQuotes(disposition.FileNameStar.HasValue ? disposition.FileNameStar : disposition.FileName).Value;
            if (name is null || name.Length <= 4 || !ArchivePaths.IsSafeSegment(name) || !name.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
                return Error("invalid_filename", "Select a file with a valid .zip filename.");

            using var archive = new MemoryStream();
            var buffer = ArrayPool<byte>.Shared.Rent(32 * 1024);
            try
            {
                int count;
                while ((count = await section.Body.ReadAsync(buffer.AsMemory(), cancellation)) != 0)
                {
                    if (archive.Length + count > limits.MaxUploadBytes)
                        return Error("upload_too_large", "The ZIP exceeds the upload limit.", 413);
                    archive.Write(buffer.AsSpan(0, count));
                }
            }
            finally
            {
                ArrayPool<byte>.Shared.Return(buffer, clearArray: true);
            }

            if (await reader.ReadNextSectionAsync(cancellation) is not null)
                return Error("invalid_upload", "Upload exactly one ZIP file at a time.");

            archive.Position = 0;
            return Results.Ok(await inspector.InspectAsync(name, archive, cancellation));
        }
        catch (InspectionException error)
        {
            return Error(error.Code, error.Message, error.Status);
        }
        catch (BadHttpRequestException error) when (error.StatusCode == 413)
        {
            return Error("upload_too_large", "The ZIP exceeds the upload limit.", 413);
        }
        catch (Exception error) when (context.RequestAborted.IsCancellationRequested && error is OperationCanceledException or IOException)
        {
            return Results.Empty;
        }
        catch (OperationCanceledException)
        {
            return Error("inspection_timeout", "Inspection took too long. Try again or use a smaller ZIP.", 408);
        }
        catch (Exception error) when ((error is IOException or InvalidDataException) && !context.RequestAborted.IsCancellationRequested)
        {
            return Error("invalid_upload", "The upload was incomplete or could not be read. Select the ZIP and try again.");
        }
        finally
        {
            concurrency.Exit(inspector.Slots);
        }
    }

    private static IResult Error(string code, string message, int status = 400) =>
        Results.Json(new { code, message }, statusCode: status);
}
