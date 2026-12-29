# Release checklist

## Local and pull request verification

- [x] Confirm the MVP build runs without AI configuration and uses fictional samples for demonstrations.
- [x] Run the locked frontend install, type check, production build, and Vitest suite.
- [x] Run the .NET solution restore, Release build, and xUnit suite.
- [x] Audit the frontend production and development dependencies and the NuGet package graphs.
- [x] Verify manual, PDF-pattern, and keyless AI checklists through ZIP validation and report export.
- [x] Verify passing, required, advisory, and mixed reports, malformed files, cancellation, and revalidation.
- [x] Review keyboard focus, dialog behavior, accessible labels and errors, and desktop and mobile layouts.
- [x] Verify that HTML opens offline and the browser can print the complete report to PDF.
- [x] Prepare the fictional AI evaluation prompt, response schema, and scoring tool.
- [ ] Run a live model evaluation and record the model, date, outcomes, and metrics.

## Production package

- [x] Restore npm and NuGet from their lockfiles and publish a fresh production package.
- [x] Start the published DLL on loopback. Verify the application, built assets, API paths, PDF worker, and production host filtering on one origin.
- [x] Verify the disabled direct AI default, upload limits and recovery after cancellation, safe errors, and temporary processing behavior.
- [x] Exercise manual, PDF-pattern, and JSON import workflows in Chrome against the published app. Download HTML and render printed PDF pages.

## GitHub publication

Verify the final `main` CI run. Build the framework-dependent ZIP from the reviewed runtime files, test it after extraction, and compute a SHA-256 checksum. Confirm GitHub accepts both assets and that the release tag points at the verified `main` commit. [v1.0.0 release](https://github.com/msiddique-dev/SubmitCheck/releases/tag/v1.0.0)

## Continuous integration

[CI](../.github/workflows/ci.yml) runs on pull requests targeting `main` and on pushes to `main`. Its two Ubuntu 24.04 jobs use Node.js 24 and .NET 10. The frontend installs from its lockfile, builds and tests. The backend restores from lockfiles, builds and tests in Release mode, publishes the combined package, and exercises the running package on loopback. Actions are pinned by commit, checkout credentials are removed, and the workflow uses a read-only token with no repository secrets. Confirm both jobs pass on the final pull request head before merging. [GitHub Actions runs](https://github.com/msiddique-dev/SubmitCheck/actions)

## Deployment decision

Recommend a local or controlled portfolio demo with direct AI disabled. Public service readiness remains pending until the intended host verifies process isolation, memory budgets, HTTPS, allowed hosts and ingress limits. [Deployment guide](DEPLOYMENT.md) · [Security review](SECURITY_REVIEW.md) · [v1.0.0 release notes](RELEASE_NOTES_v1.0.0.md)
