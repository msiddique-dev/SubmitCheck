using SubmitCheck.Api.Archives;
using SubmitCheck.Api.Documents;
using SubmitCheck.Api.Ai;
using SubmitCheck.Api;

if (args is ["--extract-pdf", var maxPages, var maxCharacters])
{
    await PdfWorker.RunAsync(int.Parse(maxPages), int.Parse(maxCharacters));
    return;
}

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddOptions<ArchiveLimits>()
    .BindConfiguration("ArchiveInspection")
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddSingleton<ArchiveInspector>();
builder.Services.AddSingleton<UploadConcurrency>();
builder.Services.AddOptions<PdfLimits>().BindConfiguration("PdfExtraction")
    .ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddSingleton<PdfExtractionService>();
builder.Services.AddAiExtraction();
var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler(error => error.Run(context =>
        Results.Json(new { code = "unexpected_error", message = "The request could not be completed." }, statusCode: 500)
            .ExecuteAsync(context)));
}

app.Use(async (context, next) =>
{
    context.Response.Headers.XContentTypeOptions = "nosniff";
    context.Response.Headers["Referrer-Policy"] = "no-referrer";
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        if (HttpMethods.IsPost(context.Request.Method) &&
            context.Request.Headers["Sec-Fetch-Site"].ToString() is "cross-site" or "same-site")
        {
            await Results.Json(new { code = "cross_origin", message = "Open SubmitCheck to use this service." },
                statusCode: 403).ExecuteAsync(context);
            return;
        }
    }
    await next(context);
});

if (app.Environment.WebRootFileProvider.GetFileInfo("index.html").Exists)
{
    app.UseDefaultFiles();
    app.UseStaticFiles(new StaticFileOptions
    {
        OnPrepareResponse = file => file.Context.Response.Headers.CacheControl =
            file.Context.Request.Path.StartsWithSegments("/assets")
                ? "public, max-age=31536000, immutable"
                : "no-cache",
    });
}

app.MapGet("/api/health", () => TypedResults.Ok(new { status = "ok" }));
app.MapArchiveInspection();
app.MapPdfExtraction();
app.MapAiExtraction();

app.Run();

// Gives the integration test a reference to this application's entry point.
public partial class Program { }
