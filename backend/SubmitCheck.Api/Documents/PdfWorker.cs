using System.Text.Json;
using UglyToad.PdfPig;
using UglyToad.PdfPig.DocumentLayoutAnalysis.TextExtractor;
using UglyToad.PdfPig.Exceptions;

namespace SubmitCheck.Api.Documents;

internal sealed record PdfPage(int Number, string Text);
internal sealed record PdfWarning(string Code, string Message, int? Page = null);
internal sealed record PdfReadResult(string Status, int PageCount, List<PdfPage> Pages, List<PdfWarning> Warnings, string? Error = null);

internal static class PdfWorker
{
    public static async Task RunAsync(int maxPages, int maxCharacters)
    {
        PdfReadResult result;
        try
        {
            using var input = new MemoryStream();
            await Console.OpenStandardInput().CopyToAsync(input);
            input.Position = 0;
            result = Extract(input, maxPages, maxCharacters);
        }
        catch (PdfDocumentEncryptedException)
        {
            result = Failure("encrypted_pdf");
        }
        catch (OutOfMemoryException)
        {
            result = Failure("processing_limit");
        }
        catch (Exception)
        {
            // Parser diagnostics may contain document data. Only the public error code crosses the pipe.
            result = Failure("invalid_pdf");
        }

        await JsonSerializer.SerializeAsync(Console.OpenStandardOutput(), result);
    }

    private static PdfReadResult Extract(Stream input, int maxPages, int maxCharacters)
    {
        using var document = PdfDocument.Open(input, ParsingOptions.LenientParsingOff);
        if (document.IsEncrypted) return Failure("encrypted_pdf");
        if (document.NumberOfPages > maxPages) return Failure("too_many_pages");

        var pages = new List<PdfPage>();
        var warnings = new List<PdfWarning>();
        var remaining = maxCharacters;
        var readable = false;
        for (var number = 1; number <= document.NumberOfPages; number++)
        {
            var text = ContentOrderTextExtractor.GetText(document.GetPage(number)).Trim();
            if (text.Length == 0)
                warnings.Add(new("no_page_text", "This page has no readable text layer. Open the original PDF to review it.", number));
            else
                readable = true;

            if (text.Length > remaining)
            {
                // Preserve complete instruction lines only. An apparently complete part of a
                // truncated line could turn a conditional instruction into a false suggestion.
                var lineEnd = text.AsSpan(0, remaining).LastIndexOf('\n');
                pages.Add(new(number, lineEnd < 0 ? "" : text[..lineEnd].TrimEnd()));
                warnings.Add(new("text_limit", "Extraction reached its text limit. Review the rest of the PDF manually.", number));
                return new("partial", document.NumberOfPages, pages, warnings);
            }

            pages.Add(new(number, text));
            remaining -= text.Length;
        }

        if (!readable)
            warnings.Add(new("no_document_text", "No readable text was found. Image-only documents require manual entry."));
        return new(readable ? (warnings.Count == 0 ? "extracted" : "partial") : "no_text", document.NumberOfPages, pages, warnings);
    }

    private static PdfReadResult Failure(string code) => new("unsupported", 0, [], [], code);
}
