# SubmitCheck

**Check before you submit.**

Students can finish an assignment and still submit the wrong ZIP. A missing file, a misnamed archive, or an extra folder can make an otherwise complete submission fail the packaging requirements.

SubmitCheck is an academic submission validator in development. The planned workflow pairs an assignment instruction PDF with a submission ZIP. Students will review and confirm the extracted requirements, then get a report showing which checks passed, what needs attention, and how to fix it.

## Development status

**Phase 2 — manual requirements.** You can build and confirm a submission checklist in your browser.

### Implemented

- A responsive home page and requirements workspace, with a fictional sample assignment to explore.
- Ten rule types with add, edit, delete, review, and confirmation. Duplicate and conflicting rules are flagged before saving.
- Browser storage for the checklist and its confirmation, with a clear action and recovery from invalid saved data.
- An ASP.NET Core `GET /api/health` endpoint that returns HTTP `200` and `{"status":"ok"}`.
- A local Vite proxy, visible API status, and automated tests for the editor model and health checks.

### Planned for the MVP

- Extract proposed packaging requirements from text-based PDFs and show supporting excerpts for review.
- Inspect ZIP contents and display a file tree with names, sizes, empty files, and duplicate contents.
- Validate naming conventions, required files and folders, extensions, and archive size and file-count limits. Warn about nested archives.
- Provide downloadable reports with passed checks, failures, warnings, unresolved requirements, and suggested corrections. Support revalidation after edits.

Optional AI-assisted extraction is a later milestone. Manual entry will remain available and the core workflow will require no paid AI service.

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
    storage["Browser storage · requirement draft"]
    browser <-->|"Load and save rules"| storage
    browser -->|"GET /api/health"| vite
    vite -->|"Forward /api requests"| api
    api -->|"HTTP 200 and JSON status"| vite
    vite -->|"Return response"| browser
```

Both development servers listen on the loopback interface. Vite forwards `/api` requests in development, so the browser only needs the frontend address. See [Architecture](docs/ARCHITECTURE.md) for the planned data flow.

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

Open [the frontend](http://127.0.0.1:5173/) and choose **Start checking** or **Try sample requirements**. The development footer shows the API connection, and the [health endpoint](http://127.0.0.1:5129/api/health) is available directly. Press `Ctrl+C` in each terminal to stop the servers.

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
3. **Planned:** Add safe instruction PDF extraction and bounded ZIP inspection.
4. **Planned:** Implement deterministic validation, reports, and revalidation.
5. **Planned:** Add end-to-end tests and CI. Evaluate optional AI extraction after the core workflow works.

See the [development roadmap](docs/DEVELOPMENT_ROADMAP.md), [rule contract](docs/VALIDATION_RULES.md), and [Git workflow](docs/DEVELOPMENT_WORKFLOW.md).

## Privacy and security

Phase 2 stores requirement data and confirmation on this browser and origin. It does not accept file uploads. Use **Clear requirements** to remove the saved list. Future file processing requires bounded resource usage, transient uploads, and no logging of submission contents. External document processing will require explicit disclosure and consent.

## Current limitations

Only the Requirements step is active. Submission upload, PDF processing, ZIP inspection, validation, reporting, and AI integration are planned. The example checks on the home page illustrate a fictional submission.

## Author

Muhammad Siddique · [msiddique-dev on GitHub](https://github.com/msiddique-dev)
