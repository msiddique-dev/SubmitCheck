# SubmitCheck portfolio copy

## LinkedIn announcement draft

I’ve released SubmitCheck, a project that helps students catch assignment ZIP packaging mistakes before submitting. It checks the sort of details that are easy to miss after finishing an assignment, like a required PDF, an exact ZIP filename, or a missing folder.

Students can build a checklist manually, review suggestions from an instruction PDF, or import AI-generated suggestions and compare them with the original page. The confirmed checklist drives deterministic validation. The result shows what passed, what needs fixing, and what is advisory, with an offline HTML report and browser printing.

I used AI assistance during development and reviewed the implementation against automated tests and fictional production demos. The release runs locally as one React and ASP.NET Core application. Live-model accuracy evaluation is still pending, and direct AI is off by default.

[GitHub repository](https://github.com/msiddique-dev/SubmitCheck) · [v1.0.0 release](https://github.com/msiddique-dev/SubmitCheck/releases/tag/v1.0.0)

## GitHub project description

Assignment ZIP validator with reviewed PDF and AI-assisted checklists, deterministic packaging checks, and exportable reports.

## Resume bullets

- Built SubmitCheck with React, TypeScript, and ASP.NET Core to validate assignment ZIPs against ten configurable rules and export offline HTML and printable reports.
- Implemented bounded ZIP inspection and PDF extraction with pooled buffers, streamed SHA-256 duplicate detection, and a time-limited PDF worker.
- Packaged a single-origin application and verified it with 105 frontend tests, 56 backend tests, and published-app smoke tests in GitHub Actions.

## Short interview explanation

SubmitCheck helps students answer one question before they upload an assignment ZIP: does it meet the packaging requirements? The API extracts PDF text and inspects archive metadata under resource limits. Students can accept rules manually or review evidence-backed suggestions. The browser applies the confirmed rules deterministically and produces a report. AI helped during development and can suggest requirements in the product. Students retain control over what validation actually checks.
