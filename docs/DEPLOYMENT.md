# Production packaging and deployment

SubmitCheck ships as one framework-dependent ASP.NET Core application. The publish target runs `npm ci` and the frontend production build, then adds the generated HTML, JavaScript, CSS, fonts, and icon to `wwwroot`. Restore uses the checked-in NuGet lockfiles. Vite and Node.js are build tools. Running the published package requires the ASP.NET Core 10 runtime and the `dotnet` host.

## Install from GitHub Releases

Install the [ASP.NET Core 10 runtime](https://dotnet.microsoft.com/en-us/download/dotnet/10.0). Download the production ZIP and its `.sha256` file into the same directory. [v1.0.0 release](https://github.com/msiddique-dev/SubmitCheck/releases/tag/v1.0.0)

```powershell
$zip = 'SubmitCheck-v1.0.0-framework-dependent.zip'
$expected = ((Get-Content -Raw "$zip.sha256").Trim() -split '\s+')[0]
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash -ine $expected) {
    throw 'The ZIP does not match the release checksum.'
}
Expand-Archive -LiteralPath $zip -DestinationPath SubmitCheck-v1.0.0
Push-Location SubmitCheck-v1.0.0
dotnet ./SubmitCheck.Api.dll --environment Production --urls http://127.0.0.1:5129
Pop-Location
```

Open [the local app](http://127.0.0.1:5129/). Stop it with Ctrl+C. The checksum verifies the downloaded bytes against the GitHub release asset.

## Build and run locally

Install Node.js 24 with npm and the .NET 10 SDK on the build machine. From the repository root in PowerShell:

```powershell
dotnet restore SubmitCheck.slnx --locked-mode
dotnet publish backend/SubmitCheck.Api/SubmitCheck.Api.csproj -c Release --no-restore -p:IncludeFrontend=true -o .local/production
Push-Location .local/production
dotnet ./SubmitCheck.Api.dll --environment Production --urls http://127.0.0.1:5129
Pop-Location
```

Open [the local production app](http://127.0.0.1:5129/). Stop it with Ctrl+C. Start from the publish directory so the server finds its settings and web root. Use a fresh output directory when packaging a different release. The production app serves hash routes such as `/#/requirements`, uses same-origin `/api` requests, and returns HTTP 404 for unknown API or asset paths.

## Production behavior

- Production host filtering allows only `localhost`, `127.0.0.1`, and `[::1]` by default. The command above binds to IPv4 loopback. Production includes no development settings, public configuration files, or source routes.
- ASP.NET Core serves the generated entry point and assets. The entry point revalidates with the browser. Hashed assets can be cached. Upload responses and AI status have `Cache-Control: no-store`.
- ZIP uploads default to 20 MiB and 45 seconds, and PDF uploads default to 10 MiB and 20 seconds. Each format admits at most two requests by default. Both formats share three in-flight slots per API process. Saturation returns HTTP 503. [ZIP limits](ARCHIVE_INSPECTION.md) · [PDF limits](PDF_REQUIREMENT_EXTRACTION.md)
- The PDF worker runs the same published DLL in its extraction mode using the local `dotnet` host. It reads through pipes, receives an allowlisted environment, and uses a 256 MiB managed heap limit and a request deadline. The managed heap limit does not cap native or aggregate memory. The worker runs under the API process's OS identity. [Security review](SECURITY_REVIEW.md)
- Direct AI is disabled by default. Keyless prompt generation and JSON import work in the browser. Optional direct analysis requires server configuration, a separate operator access code, and consent. [AI modes and privacy](AI_REQUIREMENT_EXTRACTION.md)

With the development servers stopped, run `node scripts/verify-production.mjs .local/production` from the repository root to start the published DLL on a temporary loopback port. This checks static assets and routing, host filtering, disabled direct AI, the real PDF worker, ZIP inspection, malformed files, concurrent limits, and recovery after cancelling uploads. GitHub Actions runs the same check on Ubuntu.

## Verification evidence

The Windows build used .NET SDK 10.0.402 and Node.js 24.21.0. Two publishes to separate directories produced matching SHA-256 hashes for all 11 frontend files. The published root was checked for development settings, source maps and debug symbols. The frontend and backend suites passed 105 and 56 tests respectively.

Chrome 159 verified the published app at desktop and mobile widths. Manual rules, PDF pattern suggestions, and fictional JSON imports all reached a final report. ZIP fixtures covered passing, required failures, advisory-only findings and mixed findings. The check verified malformed files, revalidation without reupload, offline HTML and the browser print flow. The two- and three-page PDFs were rendered and checked for expected content. No extracted text appeared in browser storage, and the keyless workflow made no external browser requests. [Results screenshot](images/production-results.png) · [Mobile screenshot](images/production-mobile.png)

## Free hosting feasibility

Official provider documentation was checked on 25 December 2026. No provider environment was provisioned or load-tested.

| Option | Fit for SubmitCheck |
| --- | --- |
| **Render Free web service** | Can run a Linux Docker image with .NET 10 and managed HTTPS. The free instance has 512 MB RAM and 0.1 CPU, sleeps after 15 minutes of inactivity, and shares 750 free instance hours per workspace each month. Two PDF workers can each use up to 256 MiB of managed heap before accounting for API and native memory. The free plan leaves inadequate demonstrated headroom. Ingress upload size, timeout and sustained concurrency for this workload remain unverified. [Free services](https://render.com/docs/free) · [Compute plans](https://render.com/docs/compute-plans) · [Docker](https://render.com/docs/docker) · [HTTPS and service routing](https://render.com/docs/web-services) |
| **Google Cloud Run** | Accepts Linux containers, terminates TLS, and supports configurable memory, concurrency and request deadlines. The HTTP/1 request ceiling is 32 MiB and the default deadline is five minutes. These limits accommodate the default upload sizes and application deadlines on paper. A service-level memory limit covers the container rather than isolating individual PDF workers. Billing applies beyond the free allowance, so a public service has no verified zero-cost guarantee. [Container contract](https://docs.cloud.google.com/run/docs/container-contract) · [Limits](https://docs.cloud.google.com/run/quotas) · [Timeouts](https://docs.cloud.google.com/run/docs/configuring/request-timeout) · [Concurrency](https://docs.cloud.google.com/run/docs/configuring/concurrency) · [Pricing](https://cloud.google.com/run/pricing) |
| **Local Linux container** | Microsoft's ASP.NET Core 10 runtime image can host this framework-dependent package. A container can constrain CPU and memory and publish to loopback on an existing machine. It would still contain the API and PDF worker under the same identity unless the deployment separates them. The package runs on the Ubuntu CI host. The container itself remains unverified. [Official .NET images](https://learn.microsoft.com/en-us/dotnet/core/docker/container-images) · [Docker resource limits](https://docs.docker.com/engine/containers/resource_constraints/) |
| **GitHub Pages** | Suitable for static portfolio material. It cannot run ASP.NET Core or the PDF worker, so it cannot serve the complete application. [GitHub Pages overview](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) |

## Deployment decision

Use the loopback production package for demonstrations with fictional data. Public deployment remains pending. Before accepting untrusted internet uploads, verify worker isolation, host and ingress restrictions, HTTPS, per-client and aggregate traffic limits, body-size and timeout alignment, and memory and concurrency headroom on the actual host. Keep direct AI disabled in a public demo. No hosting or paid AI service was provisioned.
