using System.Buffers;
using System.ComponentModel;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;
using SubmitCheck.Api.Archives;
using System.Text.Json;

namespace SubmitCheck.Api.Documents;

internal static class PdfEndpoints
{
    public static void MapPdfExtraction(this WebApplication app)
    {
        app.MapGet("/api/documents/limits", (IOptions<PdfLimits> options) =>
            Results.Ok(new { maxPdfBytes = options.Value.MaxUploadBytes }));
        app.MapPost("/api/documents/extract", ExtractAsync);
    }

    private static async Task<IResult> ExtractAsync(HttpContext context, PdfExtractionService service, IOptions<PdfLimits> options,
        UploadConcurrency concurrency)
    {
        var request = context.Request;
        var limits = options.Value;
        context.Response.Headers.CacheControl = "no-store";
        var requestLimit = limits.MaxUploadBytes + 64 * 1024L;
        if (request.ContentLength > requestLimit) return TooLarge();
        if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } size)
            size.MaxRequestBodySize = Math.Min(size.MaxRequestBodySize ?? requestLimit, requestLimit);

        if (!MediaTypeHeaderValue.TryParse(request.ContentType, out var type) ||
            !type.MediaType.Equals("multipart/form-data", StringComparison.OrdinalIgnoreCase))
            return Error("unsupported_upload", "Send one PDF as a multipart upload.", 415);
        var boundary = HeaderUtilities.RemoveQuotes(type.Boundary).Value;
        if (string.IsNullOrWhiteSpace(boundary) || boundary.Length > 70) return InvalidUpload();

        if (!concurrency.TryEnter(service.Slots, context.RequestAborted))
            return Error("extraction_busy", "PDF extraction is busy. Try again shortly.", 503);

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
        deadline.CancelAfter(TimeSpan.FromSeconds(limits.TimeoutSeconds));
        var cancellation = deadline.Token;
        var processing = false;
        try
        {
            var reader = new MultipartReader(boundary, request.Body) { HeadersCountLimit = 8, HeadersLengthLimit = 8 * 1024 };
            var section = await reader.ReadNextSectionAsync(cancellation);
            if (section is null || !ContentDispositionHeaderValue.TryParse(section.ContentDisposition, out var disposition) ||
                !disposition.IsFileDisposition() || HeaderUtilities.RemoveQuotes(disposition.Name).Value != "document")
                return InvalidUpload();

            var filename = HeaderUtilities.RemoveQuotes(disposition.FileNameStar.HasValue ? disposition.FileNameStar : disposition.FileName).Value;
            if (filename is null || filename.Length <= 4 || !ArchivePaths.IsSafeSegment(filename) || !filename.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
                return Error("invalid_filename", "Choose a file with a valid .pdf filename.", 400);

            using var input = new MemoryStream();
            var buffer = ArrayPool<byte>.Shared.Rent(32 * 1024);
            try
            {
                int count;
                while ((count = await section.Body.ReadAsync(buffer.AsMemory(), cancellation)) != 0)
                {
                    if (input.Length + count > limits.MaxUploadBytes) return TooLarge();
                    input.Write(buffer.AsSpan(0, count));
                }
            }
            finally { ArrayPool<byte>.Shared.Return(buffer, clearArray: true); }

            if (await reader.ReadNextSectionAsync(cancellation) is not null) return InvalidUpload();
            input.Position = 0;
            if (!input.GetBuffer().AsSpan(0, (int)input.Length).StartsWith("%PDF-"u8))
                return Error("invalid_pdf", "This file could not be read as a PDF.", 422);

            processing = true;
            var result = await service.ReadAsync(input, cancellation);
            return result.Error switch
            {
                "encrypted_pdf" => Error(result.Error, "Unlock the PDF before uploading it.", 422),
                "too_many_pages" => Error(result.Error, $"The PDF exceeds the {limits.MaxPages}-page limit.", 413),
                "processing_limit" => Error(result.Error, "The PDF exceeded the processing budget. Try a smaller or simpler PDF.", 422),
                null => Results.Ok(new { filename, sizeBytes = input.Length, result.PageCount, result.Pages, result.Warnings, result.Status }),
                _ => Error("invalid_pdf", "This file could not be read as a PDF.", 422),
            };
        }
        catch (BadHttpRequestException error) when (error.StatusCode == 413) { return TooLarge(); }
        catch (Exception error) when (context.RequestAborted.IsCancellationRequested && error is OperationCanceledException or IOException or JsonException)
        {
            return Results.Empty;
        }
        catch (Exception error) when (deadline.IsCancellationRequested && error is OperationCanceledException or IOException or JsonException)
        {
            return Error("extraction_timeout", "PDF extraction took too long. Try a smaller or simpler PDF.", 408);
        }
        catch (Exception error) when (error is IOException or InvalidDataException or JsonException or Win32Exception)
        {
            return processing
                ? Error("extraction_failed", "The PDF could not be processed. Try a smaller or simpler PDF.", 422)
                : InvalidUpload();
        }
        finally { concurrency.Exit(service.Slots); }
    }

    private static IResult InvalidUpload() => Error("invalid_upload", "Upload exactly one PDF in the document field.", 400);
    private static IResult TooLarge() => Error("upload_too_large", "The PDF exceeds the upload limit.", 413);
    private static IResult Error(string code, string message, int status) => Results.Json(new { code, message }, statusCode: status);
}
