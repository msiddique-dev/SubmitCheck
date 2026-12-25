using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace SubmitCheck.Tests;

public class HealthEndpointTests(WebApplicationFactory<Program> app)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthEndpointReturnsOkStatusAsJson()
    {
        using var client = app.CreateClient();
        using var response = await client.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));

        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("ok", body.RootElement.GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("cross-site")]
    [InlineData("same-site")]
    public async Task RejectsCrossOriginBrowserUploadsBeforeMultipartParsing(string fetchSite)
    {
        using var client = app.CreateClient();
        using var upload = new HttpRequestMessage(HttpMethod.Post, "/api/archives/inspect");
        upload.Headers.Add("Sec-Fetch-Site", fetchSite);
        using var response = await client.SendAsync(upload);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("cross_origin", body.RootElement.GetProperty("code").GetString());
    }
}
