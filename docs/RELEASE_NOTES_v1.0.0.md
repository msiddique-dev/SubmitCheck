# SubmitCheck v1.0.0 — Assignment Submission Validator

SubmitCheck helps students check the packaging of an assignment ZIP before submitting it. Build a checklist manually, review suggestions from an instruction PDF, or import AI-generated JSON and confirm the rules against the original evidence. The app inspects the ZIP and reports passing checks, required fixes, and advisory findings.

## Included

- Ten rule types for filenames, extensions, counts, size, folders, empty files, and duplicate contents.
- Bounded, in-memory ZIP inspection with a file tree, plus text extraction in a separately launched PDF worker process.
- Offline HTML reports and browser printing, with distinct required fixes and advisory findings.
- Keyless prompt copy and JSON import. Optional direct OpenAI analysis is disabled by default and requires server configuration, operator access, and consent.
- One framework-dependent production package with a React frontend and ASP.NET Core API on the same origin. The ZIP includes startup instructions and has a separate SHA-256 checksum.

## Run locally

Install the ASP.NET Core 10 runtime, verify the release ZIP's checksum, and extract it. In the extracted directory, run:

```powershell
dotnet ./SubmitCheck.Api.dll --environment Production --urls http://127.0.0.1:5129
```

Open [the local app](http://127.0.0.1:5129/). [Installation and checksum instructions](DEPLOYMENT.md)

## Verified scope

The release is intended for controlled local demonstrations with fictional inputs. Validation covers assignment packaging. Academic correctness and acceptance require separate review. PDF rules rely on a readable text layer. AI suggestions require human review, and live-model accuracy evaluation remains pending. Public upload hosting requires deployment-specific process isolation, HTTPS, resource sizing, and traffic limits.

The verification includes 105 frontend tests, 56 backend tests, an Ubuntu production smoke test, and Chrome walkthroughs on the published app. [Release checklist](RELEASE_CHECKLIST.md)
