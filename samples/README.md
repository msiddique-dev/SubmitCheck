# Samples

Run `./samples/New-DemoArchives.ps1` from the repository root in PowerShell. It produces five small, fictional ZIPs in `samples/generated/` and leaves existing files in place. The generated ZIPs are ignored by Git.

| Archive | What to inspect |
| --- | --- |
| `complete-submission.zip` | Source files, a README, and a fictional Markdown report |
| `missing-report.zip` | A smaller submission with no report entry |
| `duplicate-files.zip` | Two files with identical contents under different paths |
| `empty-files.zip` | A zero-byte notes file |
| `nested-folders.zip` | A deeper directory tree and one nested ZIP listed without opening it |

These inspection examples are for exploring archive metadata. Use the following acceptance scenarios to test the Phase 4 sample checklist.

## Validation scenarios

Run `py -3.14 samples/generate_validation_demos.py` from the repository root. The generator uses Python and ReportLab. If ReportLab is missing, install it for your generator environment with `py -3.14 -m pip install reportlab`. The application itself does not require Python. Generated archives go to `samples/validation-generated/`, which is ignored by Git. The generator preserves existing paths. For fresh output, pass `--output` and an empty directory.

Load the default sample requirements, confirm them, upload the ZIP in the relevant scenario directory, and run validation. Every ZIP uses `23F-1234_A4.zip` except the incorrect-name case, which uses `23F-1234_A4-draft.zip`.

| Directory | Passed | Required fixes | Advisory | Intended findings |
| --- | ---: | ---: | ---: | --- |
| `all-checks-passed` | 9 | 0 | 0 | None |
| `missing-pdf` | 8 | 1 | 0 | PDF minimum |
| `incorrect-name` | 8 | 1 | 0 | Exact ZIP filename |
| `insufficient-cpp` | 8 | 1 | 0 | CPP minimum |
| `forbidden-extension` | 8 | 1 | 0 | Harmless text fixture named `placeholder.exe` |
| `missing-folder` | 8 | 1 | 0 | Required `src` folder |
| `empty-file` | 8 | 0 | 1 | Zero-byte draft |
| `duplicate-content` | 8 | 0 | 1 | Two copies of README content |
| `multiple-required` | 6 | 3 | 0 | Missing README and PDF, and too few CPP files |
| `mixed-findings` | 5 | 2 | 2 | Missing PDF, forbidden extension, empty file, and duplicate contents |
