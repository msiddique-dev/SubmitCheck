# SubmitCheck v1.0.0 release notes · draft

SubmitCheck helps students check the packaging of an assignment ZIP before submitting it. Build a checklist manually, review suggestions from an instruction PDF, or import AI-generated JSON and confirm the rules against the original evidence. The app inspects the ZIP and reports passing checks, required fixes, and advisory findings.

## Included

- Ten rule types for filenames, extensions, counts, size, folders, empty files, and duplicate contents.
- Bounded, in-memory ZIP inspection with a file tree, plus text extraction in a separately launched PDF worker process.
- Offline HTML reports and browser printing, with distinct required fixes and advisory findings.
- Keyless prompt copy and JSON import. Optional direct OpenAI analysis is disabled by default and requires server configuration, operator access, and consent.
- One framework-dependent production package with a React frontend and ASP.NET Core API on the same origin. Build with Node.js 24 and the .NET 10 SDK. Run with the ASP.NET Core 10 runtime.

## Verified scope

The release branch is intended for controlled local demonstrations with fictional inputs. Validation checks packaging rather than academic correctness or acceptance. PDF rules rely on a readable text layer. AI suggestions still require human review, and live model evaluation remains pending. Public upload hosting requires deployment-specific process isolation, HTTPS, resource sizing, and traffic limits.

Use the [production instructions](DEPLOYMENT.md) and [release checklist](RELEASE_CHECKLIST.md) when reviewing the release candidate.
