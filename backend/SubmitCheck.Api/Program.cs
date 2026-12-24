using SubmitCheck.Api.Archives;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddOptions<ArchiveLimits>()
    .BindConfiguration("ArchiveInspection")
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddSingleton<ArchiveInspector>();
var app = builder.Build();

app.MapGet("/api/health", () => TypedResults.Ok(new { status = "ok" }));
app.MapArchiveInspection();

app.Run();

// Gives the integration test a reference to this application's entry point.
public partial class Program { }
