namespace SubmitCheck.Api;

// ZIP and PDF requests share a process budget as well as their individual limits.
internal sealed class UploadConcurrency : IDisposable
{
    private readonly SemaphoreSlim combined = new(3);

    public bool TryEnter(SemaphoreSlim endpoint, CancellationToken cancellation)
    {
        if (!endpoint.Wait(0, cancellation)) return false;
        try
        {
            if (combined.Wait(0, cancellation)) return true;
        }
        catch (OperationCanceledException)
        {
            endpoint.Release();
            throw;
        }
        endpoint.Release();
        return false;
    }

    public void Exit(SemaphoreSlim endpoint)
    {
        combined.Release();
        endpoint.Release();
    }

    public void Dispose() => combined.Dispose();
}
