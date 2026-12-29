# SubmitCheck

[![CI](https://github.com/msiddique-dev/SubmitCheck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/msiddique-dev/SubmitCheck/actions/workflows/ci.yml?query=branch%3Amain)

**Check before you submit.**

Students can finish an assignment and still submit the wrong ZIP. A missing file, a misnamed archive, or an extra folder can make an otherwise complete submission fail the packaging requirements.

SubmitCheck helps students check the packaging of an assignment ZIP. Students can upload an instruction PDF, review and confirm suggested requirements, and generate a report showing what passed and what needs attention.

## Development status

**Phase 9 — Production packaging.** The MVP is ready for review as a local, single-origin production package. It supports manual checklists, PDF pattern suggestions, and user-reviewed AI proposals.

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
- A single-origin production build, a separate Vite development workflow, and automated builds and tests in GitHub Actions.

For a portfolio demonstration, run the production package locally with fictional files and direct AI disabled. [Deployment guide](docs/DEPLOYMENT.md) · [Release checklist](docs/RELEASE_CHECKLIST.md) · [Security review](docs/SECURITY_REVIEW.md)

## Screenshots

The published application reviewing fictional assignments.

![Results showing required fixes, advisories, and passed checks for a fictional ZIP](docs/images/production-results.png)

![Mobile review of a fictional JSON import and its source excerpt](docs/images/production-mobile.png)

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
    host["ASP.NET Core · single origin"]
    assets["wwwroot · React assets"]
    api["API · ZIP inspection and PDF extraction"]
    worker["PDF text worker · separate process"]
    openai["OpenAI · optional direct analysis"]
    storage["Browser storage · requirement draft"]
    browser <-->|"Load and save rules"| storage
    browser <-->|"Assets and relative /api requests"| host
    host --> assets
    host --> api
    api <-->|"Bounded input and extracted text"| worker
    api -. "Consented page text through the guarded endpoint" .-> openai
```

The browser runs packaging validation against the confirmed checklist and inspected ZIP metadata. During development, Vite serves the frontend and forwards `/api` to ASP.NET Core. [Architecture](docs/ARCHITECTURE.md)

## Repository structure

```text
SubmitCheck/
├── frontend/                      React application and Vitest tests
├── backend/
│   ├── SubmitCheck.Api/           ASP.NET Core API
│   └── SubmitCheck.Tests/         xUnit integration tests
├── docs/                          Requirements, architecture, roadmap, and workflow
├── samples/                       Instructions for local synthetic samples
├── scripts/                       Published application smoke test
└── SubmitCheck.slnx                .NET solution
```

## Local setup

Install Git, Node.js 24 with npm, and the .NET 10 SDK. Clone the repository in PowerShell.

```powershell
git clone https://github.com/msiddique-dev/SubmitCheck.git
Set-Location SubmitCheck
```

### Run the production package

```powershell
dotnet restore SubmitCheck.slnx --locked-mode
dotnet publish backend/SubmitCheck.Api/SubmitCheck.Api.csproj -c Release --no-restore -p:IncludeFrontend=true -o .local/production
Push-Location .local/production
dotnet ./SubmitCheck.Api.dll --environment Production --urls http://127.0.0.1:5129
Pop-Location
```

Open [the published app](http://127.0.0.1:5129/). The package runs with the ASP.NET Core 10 runtime. [Production verification and hosting limits](docs/DEPLOYMENT.md)

### Run the development servers

```powershell
npm.cmd --prefix frontend ci
dotnet restore SubmitCheck.slnx --locked-mode
```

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
dotnet build SubmitCheck.slnx -c Release --no-restore
dotnet test SubmitCheck.slnx -c Release --no-build --no-restore
```

GitHub Actions runs these suites and verifies the published app on Ubuntu, including the PDF worker. Run the same production smoke test with `node scripts/verify-production.mjs .local/production`. [CI workflow](.github/workflows/ci.yml)

## Roadmap

1. **Complete:** Verify the local application foundation.
2. **Complete:** Add the manual rule format, editor, and confirmation.
3. **Complete:** Inspect ZIPs and display archive findings.
4. **Complete:** Match ZIP contents against confirmed rules and support revalidation.
5. **Complete:** Add Results, offline HTML report download, and browser printing.
6. **Complete:** Extract readable PDF text and support user-reviewed rule suggestions.
7. **Complete:** Add optional AI proposals, evidence checks, manual review and fictional evaluation cases.
8. **Complete:** Review security and reliability, benchmark synthetic workloads, verify accessibility and exports, and add CI.
9. **Release candidate:** Verify the single-origin production package and document public deployment requirements.

See the [development roadmap](docs/DEVELOPMENT_ROADMAP.md), [rule contract](docs/VALIDATION_RULES.md), and [Git workflow](docs/DEVELOPMENT_WORKFLOW.md).

## Privacy and security

Requirement drafts stay in browser storage and can be cleared from the workspace. ZIPs are sent to the application API for temporary processing. The app buffers the compressed archive in memory within the configured limits, streams each entry, and never executes uploaded programs or extracts entries to disk. Validation stays in the browser and uses the returned metadata. Reloading clears the inspection and its validation report.

Instruction PDFs also go to the application API for temporary processing. The extracted text stays in the current workspace session. Saved PDF rules retain their filename and page reference. [PDF privacy and limits](docs/PDF_REQUIREMENT_EXTRACTION.md)

Generating a prompt keeps extracted text in the current browser session. Sharing that prompt with an AI service is a separate user action. Direct analysis starts only after consent and operator access verification. [AI privacy and evidence checks](docs/AI_REQUIREMENT_EXTRACTION.md)

## Current limitations

PDF extraction uses the existing text layer. Scanned pages need manual review. AI proposals can omit or misinterpret instructions even when the excerpt matches, and live model evaluation remains pending. Academic correctness, marks, security, and acceptance require separate review. PDF output follows the browser's print settings. Public uploads require verified process isolation and ingress limits on the intended host. [AI evaluation](docs/AI_EVALUATION.md) · [Deployment decision](docs/DEPLOYMENT.md)

## Author

Muhammad Siddique · [msiddique-dev on GitHub](https://github.com/msiddique-dev)
