using SubmitCheck.Api.Archives;
using SubmitCheck.Api.Documents;
using SubmitCheck.Api.Ai;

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
builder.Services.AddOptions<PdfLimits>().BindConfiguration("PdfExtraction")
    .ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddSingleton<PdfExtractionService>();
builder.Services.AddAiExtraction();
var app = builder.Build();

app.MapGet("/api/health", () => TypedResults.Ok(new { status = "ok" }));
app.MapArchiveInspection();
app.MapPdfExtraction();
app.MapAiExtraction();

app.Run();

// Gives the integration test a reference to this application's entry point.
public partial class Program { }
