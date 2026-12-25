using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using UglyToad.PdfPig.Writer;

namespace SubmitCheck.Tests;

public class PdfExtractionTests(WebApplicationFactory<Program> app) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ExtractsPagesAndWarnsWhenOneHasNoText()
    {
        using var client = app.CreateClient();
        using var response = await Upload(client, CreatePdf("Include README.md.", "", "No empty files."));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        var result = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("partial", result.GetProperty("status").GetString());
        Assert.Equal("assignment.pdf", result.GetProperty("filename").GetString());
        Assert.Equal(3, result.GetProperty("pageCount").GetInt32());
        var pages = result.GetProperty("pages");
        Assert.Equal(1, pages[0].GetProperty("number").GetInt32());
        Assert.Equal("Include README.md.", pages[0].GetProperty("text").GetString());
        Assert.Equal("No empty files.", pages[2].GetProperty("text").GetString());
        Assert.Equal(2, result.GetProperty("warnings")[0].GetProperty("page").GetInt32());
    }

    [Fact]
    public async Task EmptyTextLayerHasNoTextStatus()
    {
        using var client = app.CreateClient();
        using var response = await Upload(client, CreatePdf(""));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("no_text", result.GetProperty("status").GetString());
        Assert.Equal("no_document_text", result.GetProperty("warnings")[1].GetProperty("code").GetString());
    }

    [Fact]
    public async Task RejectsWrongFormatAndCorruptPdfWithSafeErrors()
    {
        using var client = app.CreateClient();
        foreach (var bytes in new[] { "plain text"u8.ToArray(), "%PDF-1.7\nIncomplete fixture"u8.ToArray() })
        {
            using var response = await Upload(client, bytes);
            await AssertError(response, HttpStatusCode.UnprocessableEntity, "invalid_pdf");
        }
        using var wrongType = await client.PostAsync("/api/documents/extract", new StringContent("unrelated"));
        await AssertError(wrongType, HttpStatusCode.UnsupportedMediaType, "unsupported_upload");
        using var wrongName = await Upload(client, CreatePdf("Sample"), "other.txt");
        await AssertError(wrongName, HttpStatusCode.BadRequest, "invalid_filename");
    }

    [Theory]
    [InlineData("MaxPages", "1", "too_many_pages")]
    [InlineData("MaxUploadBytes", "32", "upload_too_large")]
    public async Task AppliesConfiguredUploadAndPageLimits(string setting, string value, string code)
    {
        using var host = WithLimit(setting, value);
        using var client = host.CreateClient();
        using var response = await Upload(client, CreatePdf("One", "Two"));
        await AssertError(response, HttpStatusCode.RequestEntityTooLarge, code);
    }

    [Fact]
    public async Task ALineCutByTheTextLimitCannotBecomeAPartialSuggestion()
    {
        using var host = WithLimit("MaxCharacters", "19");
        using var client = host.CreateClient();
        using var response = await Upload(client, CreatePdf("Include README.md or include notes.txt."));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("partial", result.GetProperty("status").GetString());
        Assert.Equal("", result.GetProperty("pages")[0].GetProperty("text").GetString());
        Assert.Equal("text_limit", result.GetProperty("warnings")[0].GetProperty("code").GetString());
    }

    private WebApplicationFactory<Program> WithLimit(string name, string value) => app.WithWebHostBuilder(builder =>
        builder.ConfigureAppConfiguration((_, configuration) => configuration.AddInMemoryCollection(
            new Dictionary<string, string?> { [$"PdfExtraction:{name}"] = value })));

    private static byte[] CreatePdf(params string[] pages)
    {
        var builder = new PdfDocumentBuilder();
        var font = builder.AddStandard14Font(UglyToad.PdfPig.Fonts.Standard14Fonts.Standard14Font.Helvetica);
        foreach (var text in pages)
        {
            var page = builder.AddPage(UglyToad.PdfPig.Content.PageSize.A4);
            if (text.Length > 0) page.AddText(text, 12, new UglyToad.PdfPig.Core.PdfPoint(50, 700), font);
        }
        return builder.Build();
    }

    private static async Task<HttpResponseMessage> Upload(HttpClient client, byte[] bytes, string name = "assignment.pdf")
    {
        using var form = new MultipartFormDataContent();
        form.Add(new ByteArrayContent(bytes), "document", name);
        return await client.PostAsync("/api/documents/extract", form);
    }

    private static async Task AssertError(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(code, result.GetProperty("code").GetString());
        Assert.Equal(2, result.EnumerateObject().Count());
    }
}
