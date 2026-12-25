using System.Buffers.Binary;
using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace SubmitCheck.Tests;

public class ArchiveEndpointTests(WebApplicationFactory<Program> app) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ReportsArchiveMetadataAndInferredFolders()
    {
        var zip = CreateZip(("src/", null), ("src/project/Main.CPP", "abc"), ("docs/report.PDF", "report"),
            ("README", "read"), ("docs/.notes", "notes"), ("assets/", null));
        using var client = app.CreateClient();
        using var response = await PostZip(client, zip, "Fictional résumé.ZIP");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        var body = await ReadBody(response);
        Assert.Equal("Fictional résumé.ZIP", body.GetProperty("archiveName").GetString());
        Assert.Equal(zip.Length, body.GetProperty("archiveSizeBytes").GetInt64());
        Assert.Equal(4, body.GetProperty("fileCount").GetInt32());
        Assert.Equal(4, body.GetProperty("folderCount").GetInt32());
        Assert.Equal(18, body.GetProperty("expandedBytes").GetInt64());

        var entries = body.GetProperty("entries").EnumerateArray().ToDictionary(entry => entry.GetProperty("path").GetString()!);
        Assert.Equal(8, entries.Count);
        Assert.True(entries["src/project"].GetProperty("isDirectory").GetBoolean());
        Assert.False(entries["src/project"].GetProperty("isEmpty").GetBoolean());
        Assert.Equal("Main.CPP", entries["src/project/Main.CPP"].GetProperty("filename").GetString());
        Assert.Equal(".cpp", entries["src/project/Main.CPP"].GetProperty("extension").GetString());
        Assert.Equal(3, entries["src/project/Main.CPP"].GetProperty("sizeBytes").GetInt64());
        var extensions = body.GetProperty("extensions").EnumerateArray().ToDictionary(item =>
            item.GetProperty("extension").GetString() ?? "none", item => item.GetProperty("fileCount").GetInt32());
        Assert.Equal(2, extensions["none"]);
        Assert.Equal(1, extensions[".cpp"]);
        Assert.Equal(1, extensions[".pdf"]);
    }

    [Fact]
    public async Task IdentifiesEmptyFilesAndIdenticalContentsWithoutOpeningNestedArchives()
    {
        var zip = CreateZip(("src/", null), ("a.txt", "abc"), ("src/b.txt", "abc"), ("c.txt", "xyz"),
            ("empty.txt", ""), ("src/deep.zip", "illustrative nested archive filename"));
        using var client = app.CreateClient();
        using var response = await PostZip(client, zip);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadBody(response);
        Assert.Equal("empty.txt", Assert.Single(body.GetProperty("emptyFiles").EnumerateArray()).GetString());
        var group = Assert.Single(body.GetProperty("duplicateGroups").EnumerateArray());
        Assert.Equal(new[] { "a.txt", "src/b.txt" }, group.GetProperty("paths").EnumerateArray().Select(path => path.GetString()));
        var entries = body.GetProperty("entries").EnumerateArray().ToDictionary(entry => entry.GetProperty("path").GetString()!);
        Assert.Equal(group.GetProperty("id").GetString(), entries["a.txt"].GetProperty("duplicateGroupId").GetString());
        Assert.Equal(JsonValueKind.Null, entries["c.txt"].GetProperty("duplicateGroupId").ValueKind);
        Assert.True(entries["src/deep.zip"].GetProperty("isNestedArchive").GetBoolean());
        Assert.Equal("nested_archive", Assert.Single(body.GetProperty("warnings").EnumerateArray()).GetProperty("code").GetString());
    }

    [Fact]
    public async Task EmptyZipReturnsMetadataAndAnExplicitWarning()
    {
        using var client = app.CreateClient();
        using var response = await PostZip(client, CreateZip());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadBody(response);
        Assert.Equal(0, body.GetProperty("fileCount").GetInt32());
        Assert.Empty(body.GetProperty("entries").EnumerateArray());
        Assert.Equal("no_files", Assert.Single(body.GetProperty("warnings").EnumerateArray()).GetProperty("code").GetString());
    }

    [Theory]
    [InlineData("../report.txt")]
    [InlineData("/report.txt")]
    [InlineData("root\\report.txt")]
    [InlineData("root//report.txt")]
    [InlineData("root/./report.txt")]
    [InlineData("root/NUL.txt")]
    [InlineData("root/report.txt.")]
    [InlineData("root/report\u202Etxt")]
    public async Task RejectsUnsafeEntryNames(string path)
    {
        using var client = app.CreateClient();
        using var response = await PostZip(client, CreateZip((path, "fictional")));
        await AssertError(response, HttpStatusCode.BadRequest, "unsafe_path");
        Assert.DoesNotContain(path, await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("readme.txt", "readme.txt")]
    [InlineData("README.txt", "readme.txt")]
    [InlineData("Src/a.txt", "src/b.txt")]
    [InlineData("src", "src/report.txt")]
    [InlineData("café.txt", "cafe\u0301.txt")]
    public async Task RejectsDuplicateOrAmbiguousPaths(string first, string second)
    {
        using var client = app.CreateClient();
        using var response = await PostZip(client, CreateZip((first, "one"), (second, "two")));
        await AssertError(response, HttpStatusCode.BadRequest, "duplicate_path");
    }

    [Fact]
    public async Task RejectsNonZipAndDamagedContents()
    {
        using var client = app.CreateClient();
        using var notZip = await PostZip(client, "not a ZIP"u8.ToArray());
        await AssertError(notZip, HttpStatusCode.BadRequest, "invalid_zip");

        var zip = CreateZip(("note.txt", "intact data"));
        var dataStart = 30 + BinaryPrimitives.ReadUInt16LittleEndian(zip.AsSpan(26)) + BinaryPrimitives.ReadUInt16LittleEndian(zip.AsSpan(28));
        zip[dataStart] ^= 1;
        using var corrupt = await PostZip(client, zip);
        await AssertError(corrupt, HttpStatusCode.BadRequest, "invalid_zip");
    }

    [Fact]
    public async Task RejectsEncryptedFlagAndNonRegularEntryType()
    {
        using var client = app.CreateClient();
        var flagged = CreateZip(("note.txt", "test"));
        flagged[6] |= 1;
        using var encrypted = await PostZip(client, flagged);
        await AssertError(encrypted, HttpStatusCode.BadRequest, "encrypted_zip");

        var type = CreateZip(("note.txt", "test"));
        BinaryPrimitives.WriteUInt32LittleEndian(type.AsSpan(CentralOffset(type) + 38), 0xA0000000);
        using var unsupported = await PostZip(client, type);
        await AssertError(unsupported, HttpStatusCode.BadRequest, "unsupported_entry");
    }

    [Theory]
    [InlineData("MaxUploadBytes", "80", "upload_too_large")]
    [InlineData("MaxFileBytes", "3", "inspection_limit")]
    [InlineData("MaxExpandedBytes", "6", "inspection_limit")]
    [InlineData("MaxEntries", "1", "inspection_limit")]
    [InlineData("MaxFolderDepth", "1", "inspection_limit")]
    [InlineData("MaxTreeNodes", "2", "inspection_limit")]
    public async Task EnforcesConfiguredLimits(string option, string value, string code)
    {
        using var host = SetLimit(option, value);
        using var client = host.CreateClient();
        using var response = await PostZip(client, CreateZip(("root/nested/a.txt", "1234"), ("b.txt", "5678")));
        await AssertError(response, HttpStatusCode.RequestEntityTooLarge, code);
    }

    [Fact]
    public async Task RejectsAnUnderstatedEntryThatWouldExceedTheExpansionBudget()
    {
        using var host = SetLimit("MaxFileBytes", "5");
        using var client = host.CreateClient();
        var zip = CreateZip(("report.txt", "123456789"));
        BinaryPrimitives.WriteUInt32LittleEndian(zip.AsSpan(22), 1);
        BinaryPrimitives.WriteUInt32LittleEndian(zip.AsSpan(CentralOffset(zip) + 24), 1);
        using var response = await PostZip(client, zip);
        // The ZIP reader may reject the inconsistent length before the running byte count reaches the limit.
        if (response.StatusCode == HttpStatusCode.BadRequest)
            await AssertError(response, HttpStatusCode.BadRequest, "invalid_zip");
        else
            await AssertError(response, HttpStatusCode.RequestEntityTooLarge, "inspection_limit");
    }

    [Fact]
    public async Task CountsPhysicalRecordsWhenEndRecordUnderstatesTheCount()
    {
        using var host = SetLimit("MaxEntries", "1");
        using var client = host.CreateClient();
        var zip = CreateZip(("a.txt", "a"), ("b.txt", "b"));
        BinaryPrimitives.WriteUInt16LittleEndian(zip.AsSpan(zip.Length - 14), 1);
        BinaryPrimitives.WriteUInt16LittleEndian(zip.AsSpan(zip.Length - 12), 1);
        using var response = await PostZip(client, zip);
        await AssertError(response, HttpStatusCode.RequestEntityTooLarge, "inspection_limit");
    }

    [Fact]
    public async Task AcceptsDeflateWithAStandardDataDescriptorFromAStreamedZipWriter()
    {
        using var output = new NonSeekableMemoryStream();
        var bytes = Encoding.UTF8.GetBytes(new string('a', 1024));
        using (var zip = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
        {
            using var entry = zip.CreateEntry("readme.txt", CompressionLevel.Optimal).Open();
            entry.Write(bytes);
        }
        using var client = app.CreateClient();
        using var response = await PostZip(client, output.ToArray());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1024, (await ReadBody(response)).GetProperty("expandedBytes").GetInt64());
    }

    private sealed class NonSeekableMemoryStream : MemoryStream
    {
        public override bool CanSeek => false;
    }

    [Fact]
    public async Task LimitsEndpointAndMultipartErrorsUseThePublicContract()
    {
        using var host = SetLimit("MaxUploadBytes", "900");
        using var client = host.CreateClient();
        var limits = await client.GetFromJsonAsync<JsonElement>("/api/archives/limits");
        Assert.Equal(900, limits.GetProperty("maxArchiveBytes").GetInt32());

        using var wrongContent = await client.PostAsync("/api/archives/inspect", new StringContent("not multipart"));
        await AssertError(wrongContent, HttpStatusCode.UnsupportedMediaType, "unsupported_upload");
        using var wrongName = await PostZip(client, CreateZip(), "unsafe.txt");
        await AssertError(wrongName, HttpStatusCode.BadRequest, "invalid_filename");
        using var wrongField = await PostZip(client, CreateZip(), field: "anotherField");
        await AssertError(wrongField, HttpStatusCode.BadRequest, "invalid_upload");

        using var multipart = new MultipartFormDataContent();
        multipart.Add(new ByteArrayContent(CreateZip()), "archive", "first.zip");
        multipart.Add(new ByteArrayContent(CreateZip()), "archive", "second.zip");
        using var multiple = await client.PostAsync("/api/archives/inspect", multipart);
        await AssertError(multiple, HttpStatusCode.BadRequest, "invalid_upload");
    }

    private WebApplicationFactory<Program> SetLimit(string option, string value) => app.WithWebHostBuilder(builder =>
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            [$"ArchiveInspection:{option}"] = value
        })));

    private static async Task<HttpResponseMessage> PostZip(HttpClient client, byte[] bytes, string name = "sample.zip", string field = "archive")
    {
        using var form = new MultipartFormDataContent();
        form.Add(new ByteArrayContent(bytes), field, name);
        return await client.PostAsync("/api/archives/inspect", form);
    }

    private static async Task<JsonElement> ReadBody(HttpResponseMessage response) => await response.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task AssertError(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        var body = await ReadBody(response);
        Assert.Equal(code, body.GetProperty("code").GetString());
        Assert.False(string.IsNullOrWhiteSpace(body.GetProperty("message").GetString()));
        Assert.Equal(2, body.EnumerateObject().Count());
    }

    private static int CentralOffset(byte[] zip) => (int)BinaryPrimitives.ReadUInt32LittleEndian(zip.AsSpan(zip.Length - 6));

    private static byte[] CreateZip(params (string Path, string? Contents)[] files)
    {
        using var stream = new MemoryStream();
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true, Encoding.UTF8))
        {
            foreach (var (path, contents) in files)
            {
                var entry = zip.CreateEntry(path, CompressionLevel.NoCompression);
                if (contents is null) continue;
                using var content = entry.Open();
                content.Write(Encoding.UTF8.GetBytes(contents));
            }
        }
        return stream.ToArray();
    }
}
