# Changelog

## v1.0.0

- Package the React production build alongside the ASP.NET Core API on one origin. Use the package on loopback with the ASP.NET Core 10 runtime.
- Lock NuGet dependencies and verify the published application on Ubuntu CI, including its PDF worker and shared upload limits.
- Document deployment feasibility, production safety limits, verification steps, and the local demo workflow.
- Publish a tested framework-dependent ZIP with a SHA-256 checksum. Add production screenshots and an interview guide.

## MVP functionality

- Create and confirm assignment rules manually, extract suggestions from a readable PDF, or import reviewed AI-generated JSON.
- Inspect ZIP submissions and validate them against the configured packaging rules. Export reports as offline HTML or print them to PDF.
- Keep direct AI optional and disabled by default. Apply upload and processing limits and retain only the checklist and its source references in browser storage.
