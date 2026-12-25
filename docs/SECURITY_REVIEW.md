# Security review

Phase 8 reviewed the browser, ZIP and PDF endpoints, optional AI endpoint, report export, storage, and build dependencies. Verification used fictional local files and mock provider responses.

## Findings and changes

| Finding | Change |
| --- | --- |
| The PDF worker inherited the API process environment. | The worker receives a short allowlist for runtime and OS startup. Application configuration, AI credentials, and unrelated environment variables stay in the API process. Worker runtime diagnostics are disabled. |
| Separate ZIP and PDF limits allowed their maximum concurrency to add together. | A three-request process-wide gate covers upload buffering and parsing across both endpoints. Existing endpoint limits still apply. A saturated request returns HTTP 503. |
| Direct AI requests reserved concurrency after reading the body. | An authenticated request now reserves the single slot before buffering the body. Only a valid, consented request counts toward the provider quota. |
| A browser could submit a cross-origin multipart request even without reading the reply. | API POSTs marked `cross-site` or `same-site` by browser Fetch Metadata receive HTTP 403 before body processing. Clients without the header are governed by the ordinary endpoint controls. |
| Client disconnections and unexpected failures needed distinct handling. | Interrupted uploads release their slots. Production uses a generic JSON response for unexpected errors, and API responses set `X-Content-Type-Options: nosniff`. |

## Controls verified

- **ZIP inspection.** The API accepts one bounded upload and never extracts an entry onto the filesystem. It validates layout, entry kinds, paths, counts and tree depth, and verifies streamed sizes and CRC. Oversize and corrupt archives return controlled errors. Nested archive contents remain unopened. [Archive details](ARCHIVE_INSPECTION.md)
- **PDF processing.** Parsing runs in a child process with a deadline and a 256 MiB managed GC heap limit. Upload, page and text limits bound the normal workload. The application extracts text and does not run document JavaScript or render interactive PDF features. The worker is terminated when the parent request is cancelled. [PDF details](PDF_REQUIREMENT_EXTRACTION.md)
- **Browser and reports.** Filenames and extracted text render as React text. Export escapes dynamic values and the standalone HTML has a restrictive content security policy. Browser storage contains confirmed or draft rules and source references. Downloads may contain private filenames, so treat them as assignment records.
- **Direct AI.** The provider remains disabled by default. The server checks an independent bearer access code and explicit consent before use. It sends numbered extracted text and a temporary document ID to a fixed provider endpoint and requests `store: false`. The application validates the structure and evidence and requires human approval. Prompt injection can still affect interpretation. The local quota is one request at a time, four provider attempts per UTC minute and 40 per UTC day. [AI privacy and limits](AI_REQUIREMENT_EXTRACTION.md)

The malformed ZIP regression allows two controlled rejections for an understated size. The reader can identify corruption before streaming crosses the expansion budget, or the byte counter can reach the limit first. The hosted Linux and local Windows checks exercise these paths. Valid archives that exceed configured limits must still return HTTP 413.

## Dependency checks


On 25 December 2026 the official npm registry reported **zero known vulnerabilities** for both `npm audit --omit=dev` and the full `npm audit --include=dev` graph. The configured mirror does not serve the advisory endpoint, so the audit used `--registry https://registry.npmjs.org`. NuGet reported **zero known vulnerabilities** across the API and test projects using `dotnet package list --project SubmitCheck.slnx --include-transitive --vulnerable`. No dependency versions were changed. [npm audit reference](https://docs.npmjs.com/cli/v11/commands/npm-audit) · [NuGet audit reference](https://learn.microsoft.com/en-us/nuget/concepts/auditing-packages)

## Deployment boundary

The application is ready for local portfolio demonstrations with synthetic files. Its parser process uses the API's OS identity, and a managed heap limit does not cap native memory or total process memory. Concurrency and AI quotas apply per API process. Fetch Metadata provides a browser signal and is not client authentication. The application ships without deployment-wide rate limiting, authentication, or a tested reverse proxy configuration. Public processing of untrusted submissions should wait for tested OS isolation, infrastructure-level resource and connection limits, HTTPS and host configuration. Leave direct AI disabled for public demos. [Performance evidence](PERFORMANCE_EVALUATION.md) · [Release checklist](RELEASE_CHECKLIST.md)
