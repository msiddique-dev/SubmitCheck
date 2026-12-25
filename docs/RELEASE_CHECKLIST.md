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

## Continuous integration

[CI](../.github/workflows/ci.yml) runs on pull requests targeting `main` and on pushes to `main`. Its two Ubuntu 24.04 jobs use Node.js 24 and .NET 10. The frontend installs from its lockfile, builds and tests. The backend restores, builds and tests in Release mode. Actions are pinned by commit, checkout credentials are removed, and the workflow uses a read-only token with no repository secrets. Direct AI is disabled on the hosted runner. Confirm both jobs pass on the final pull request head before merging. [GitHub Actions runs](https://github.com/msiddique-dev/SubmitCheck/actions)

## Deployment decision

Recommend a local or controlled portfolio demo with direct AI disabled. Before a public service accepts untrusted files, verify process isolation and memory budgets on the actual host, force HTTPS, restrict allowed hosts, and configure ingress connection and upload limits. Repeat dependency and workflow verification for the deployed revision. [Security review](SECURITY_REVIEW.md) · [Performance evaluation](PERFORMANCE_EVALUATION.md)
