using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace SubmitCheck.Api.Documents;

public sealed class PdfLimits
{
    [Range(1, 20 * 1024 * 1024)] public int MaxUploadBytes { get; init; } = 10 * 1024 * 1024;
    [Range(1, 100)] public int MaxPages { get; init; } = 50;
    [Range(1, 200_000)] public int MaxCharacters { get; init; } = 100_000;
    [Range(1, 4)] public int ConcurrentRequests { get; init; } = 2;
    [Range(1, 60)] public int TimeoutSeconds { get; init; } = 20;
}

internal sealed class PdfExtractionService(IOptions<PdfLimits> options) : IDisposable
{
    public SemaphoreSlim Slots { get; } = new(options.Value.ConcurrentRequests);

    public async Task<PdfReadResult> ReadAsync(Stream input, CancellationToken cancellation)
    {
        var start = new ProcessStartInfo
        {
            FileName = Environment.GetEnvironmentVariable("DOTNET_HOST_PATH") ?? "dotnet",
            UseShellExecute = false,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        start.ArgumentList.Add(typeof(PdfWorker).Assembly.Location);
        start.ArgumentList.Add("--extract-pdf");
        start.ArgumentList.Add(options.Value.MaxPages.ToString(CultureInfo.InvariantCulture));
        start.ArgumentList.Add(options.Value.MaxCharacters.ToString(CultureInfo.InvariantCulture));
        start.Environment.Clear();
        foreach (var name in new[] { "PATH", "SystemRoot", "WINDIR", "TMP", "TEMP", "TMPDIR", "DOTNET_ROOT",
            "DOTNET_ROOT_X64", "DOTNET_ROOT_X86", "DOTNET_ROOT_ARM64", "DOTNET_ROOT(x86)" })
        {
            if (Environment.GetEnvironmentVariable(name) is { } value) start.Environment[name] = value;
        }
        start.Environment["DOTNET_GCHeapHardLimit"] = "10000000"; // 256 MiB, hexadecimal .NET runtime setting
        start.Environment["DOTNET_EnableDiagnostics"] = "0";

        cancellation.ThrowIfCancellationRequested();
        using var worker = Process.Start(start) ?? throw new IOException("PDF worker unavailable.");
        using var stopWorker = cancellation.Register(() => Kill(worker));
        var drainError = worker.StandardError.BaseStream.CopyToAsync(Stream.Null);
        try
        {
            await input.CopyToAsync(worker.StandardInput.BaseStream, cancellation);
            await worker.StandardInput.BaseStream.DisposeAsync();
            var result = await JsonSerializer.DeserializeAsync<PdfReadResult>(worker.StandardOutput.BaseStream, cancellationToken: cancellation);
            await worker.WaitForExitAsync(cancellation);
            cancellation.ThrowIfCancellationRequested();
            return worker.ExitCode == 0 && result is not null ? result : throw new IOException("PDF worker failed.");
        }
        finally
        {
            Kill(worker);
            await worker.WaitForExitAsync();
            await drainError;
        }
    }

    private static void Kill(Process worker)
    {
        try { if (!worker.HasExited) worker.Kill(); }
        catch (InvalidOperationException) { }
        catch (Win32Exception) when (worker.HasExited) { }
    }

    public void Dispose() => Slots.Dispose();
}
