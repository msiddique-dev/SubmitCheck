# Samples

Run `./samples/New-DemoArchives.ps1` from the repository root in PowerShell. It produces five small, fictional ZIPs in `samples/generated/` and leaves existing files in place. The generated ZIPs are ignored by Git.

| Archive | What to inspect |
| --- | --- |
| `complete-submission.zip` | Source files, a README, and a fictional Markdown report |
| `missing-report.zip` | A smaller submission with no report entry |
| `duplicate-files.zip` | Two files with identical contents under different paths |
| `empty-files.zip` | A zero-byte notes file |
| `nested-folders.zip` | A deeper directory tree and one nested ZIP listed without opening it |

Phase 3 reports archive contents and findings. `missing-report.zip` can be inspected successfully. Whether a report was required is a Phase 4 rule-matching question. Use synthetic files when sharing fixtures.
