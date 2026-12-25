# SubmitCheck

**Check before you submit.**

Students can finish an assignment and still submit the wrong ZIP. A missing file, a misnamed archive, or an extra folder can make an otherwise complete submission fail the packaging requirements.

SubmitCheck helps students check the packaging of an assignment ZIP. Students can upload an instruction PDF, review and confirm suggested requirements, and generate a report showing what passed and what needs attention.

## Development status

**Phase 8 — MVP release readiness.** The complete workflow supports manual, PDF-pattern, and user-reviewed AI suggestions. The release review verified the main flows, hardened upload processing, and added pull request CI.

### Implemented

- A responsive home page and requirements workspace, with a fictional sample assignment to explore.
- Ten rule types with add, edit, delete, review, and confirmation. Duplicate and conflicting rules are flagged before saving.
- Temporary server-side PDF text extraction, conservative rule suggestions, and page references. Review and confirm all requirements before validation. [PDF workflow and limits](docs/PDF_REQUIREMENT_EXTRACTION.md)
- A keyless prompt and JSON import workflow with source evidence checks. Operators can optionally enable guarded direct OpenAI analysis. [AI extraction and configuration](docs/AI_REQUIREMENT_EXTRACTION.md)
- Browser storage for the checklist and its confirmation, with a clear action and recovery from invalid saved data.
- ZIP upload with browse and drag-and-drop, bounded server-side inspection, and a mobile-friendly folder explorer. It shows file sizes, extensions, empty files, duplicate contents, and nested archive entries.
- Client-side validation for all ten requirement types, with outcome counts, filters, suggested corrections, and related paths. Revalidate a confirmed checklist against the current inspection without uploading again.
- A Results stage with a prioritized correction checklist, offline HTML download, and browser printing or Save as PDF. [Report workflow](docs/VALIDATION_REPORTS.md)
- An ASP.NET Core `GET /api/health` endpoint that returns HTTP `200` and `{"status":"ok"}`.
- A local Vite proxy, visible API status, and automated tests for the editor model and health checks.

For a portfolio demonstration, run locally with fictional files and direct AI disabled. The remaining evaluation, deployment constraints, and verification steps are recorded in the release documents. [Release checklist](docs/RELEASE_CHECKLIST.md) · [Security review](docs/SECURITY_REVIEW.md) · [Performance evaluation](docs/PERFORMANCE_EVALUATION.md)

## Technology stack

| Layer | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Lucide React, locally served Inter |
| Backend | C#, ASP.NET Core minimal API, .NET 10 |
| Tests | Vitest and xUnit with ASP.NET Core TestHost |

## Architecture

```mermaid
flowchart LR
    browser["Browser · React UI"]
    vite["Vite dev server · port 5173"]
    api["ASP.NET Core API · port 5129"]
    openai["OpenAI · optional direct analysis"]
    storage["Browser storage · requirement draft"]
    browser <-->|"Load and save rules"| storage
    browser -->|"PDF and ZIP uploads, health and optional AI analysis"| vite
    vite -->|"Forward /api requests"| api
    api -->|"Extracted text, inspection metadata, or AI proposals"| vite
    api -. "Consented page text through the guarded endpoint" .-> openai
    vite -->|"Return response"| browser
```

Both development servers listen on the loopback interface. Vite forwards `/api` requests in development, so the browser only needs the frontend address. [Architecture](docs/ARCHITECTURE.md)

## Repository structure

```text
SubmitCheck/
├── frontend/                      React application and Vitest tests
├── backend/
│   ├── SubmitCheck.Api/           ASP.NET Core API
│   └── SubmitCheck.Tests/         xUnit integration tests
├── docs/                          Requirements, architecture, roadmap, and workflow
├── samples/                       Instructions for local synthetic samples
└── SubmitCheck.slnx                .NET solution
```

## Local setup

Install Git, Node.js 24 with npm, and the .NET 10 SDK. Clone the repository and run the setup commands in PowerShell. The application uses two local processes with no database or container setup.

```powershell
git clone https://github.com/msiddique-dev/SubmitCheck.git
Set-Location SubmitCheck
npm.cmd --prefix frontend ci
dotnet restore SubmitCheck.slnx
```

### Run the frontend and backend

Start the API in one terminal.

```powershell
dotnet run --project backend/SubmitCheck.Api --launch-profile http
```

Start Vite in a second terminal at the repository root.

```powershell
npm.cmd --prefix frontend run dev
```

Open the frontend and choose **Start checking**. Upload an assignment PDF or enter requirements manually, then confirm the checklist. Upload a ZIP in Submission, select **Run validation**, and choose **View report** to export the results. Press `Ctrl+C` in each terminal to stop the servers. [Local frontend](http://127.0.0.1:5173/)

Generate the ten fictional validation ZIPs using `py -3.14 samples/generate_validation_demos.py` with ReportLab installed. Start with `samples/validation-generated/all-checks-passed/23F-1234_A4.zip` and the default sample checklist. See [sample setup](samples/README.md), the [inspection API](docs/ARCHIVE_INSPECTION.md), and the [validation engine](docs/VALIDATION_ENGINE.md).

### Build and run automated tests

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
dotnet build SubmitCheck.slnx --no-restore
dotnet test SubmitCheck.slnx --no-build
```

## Roadmap

1. **Complete:** Verify the local application foundation.
2. **Complete:** Add the manual rule format, editor, and confirmation.
3. **Complete:** Inspect ZIPs and display archive findings.
4. **Complete:** Match ZIP contents against confirmed rules and support revalidation.
5. **Complete:** Add Results, offline HTML report download, and browser printing.
6. **Complete:** Extract readable PDF text and support user-reviewed rule suggestions.
7. **Complete:** Add optional AI proposals, evidence checks, manual review and fictional evaluation cases.
8. **Complete:** Review security and reliability, benchmark synthetic workloads, verify accessibility and exports, and add CI.

See the [development roadmap](docs/DEVELOPMENT_ROADMAP.md), [rule contract](docs/VALIDATION_RULES.md), and [Git workflow](docs/DEVELOPMENT_WORKFLOW.md).

## Privacy and security

Requirement drafts stay in browser storage and can be cleared from the workspace. ZIPs are sent to the application API for temporary processing. The app buffers the compressed archive in memory within the configured limits, streams each entry, and never executes uploaded programs or extracts entries to disk. Validation stays in the browser and uses the returned metadata. Reloading clears the inspection and its validation report.

Instruction PDFs also go to the application API for temporary processing. The extracted text stays in the current workspace session. Saved PDF rules retain their filename and page reference. [PDF privacy and limits](docs/PDF_REQUIREMENT_EXTRACTION.md)

Generating a prompt keeps extracted text in the current browser session. Sharing that prompt with an AI service is a separate user action. Direct analysis starts only after consent and operator access verification. [AI privacy and evidence checks](docs/AI_REQUIREMENT_EXTRACTION.md)

## Current limitations

PDF extraction uses the existing text layer. Scanned pages need manual review. AI proposals can omit or misinterpret instructions even when the excerpt matches. Academic correctness, marks, security, and acceptance require separate review. PDF output follows the browser's print settings.

## Author

Muhammad Siddique · [msiddique-dev on GitHub](https://github.com/msiddique-dev)
