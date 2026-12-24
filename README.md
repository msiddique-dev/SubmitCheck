# SubmitCheck

**Check before you submit.**

Students can finish an assignment and still submit the wrong ZIP. A missing file, a misnamed archive, or an extra folder can make an otherwise complete submission fail the packaging requirements.

SubmitCheck is an academic submission validator in development. The planned workflow pairs an assignment instruction PDF with a submission ZIP. Students will review and confirm the extracted requirements, then get a report showing which checks passed, what needs attention, and how to fix it.

## Development status

**Phase 1 — project foundation.** SubmitCheck currently verifies that the frontend can talk to the API.

### Implemented

- A React page with connection status and a retry button.
- An ASP.NET Core `GET /api/health` endpoint that returns HTTP `200` and `{"status":"ok"}`.
- A local Vite proxy and automated tests for the frontend health client and backend endpoint.

### Planned for the MVP

- Extract packaging requirements from text-based PDFs, show the supporting excerpts, and let students create, edit, and confirm rules.
- Inspect ZIP contents and display a file tree with names, sizes, empty files, and duplicate contents.
- Validate naming conventions, required files and folders, extensions, and archive size and file-count limits. Warn about nested archives.
- Provide downloadable reports with passed checks, failures, warnings, unresolved requirements, and suggested corrections. Support revalidation after edits.

Optional AI-assisted extraction is a later milestone. Manual entry will remain available and the core workflow will require no paid AI service.

## Technology stack

| Layer | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Lucide React |
| Backend | C#, ASP.NET Core minimal API, .NET 10 |
| Tests | Vitest and xUnit with ASP.NET Core TestHost |

## Architecture

```mermaid
flowchart LR
    browser["Browser · React UI"]
    vite["Vite dev server · port 5173"]
    api["ASP.NET Core API · port 5129"]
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

Open [the frontend](http://127.0.0.1:5173/) and look for “Connected to the SubmitCheck API.” You can check the [API endpoint](http://127.0.0.1:5129/api/health) directly. Press `Ctrl+C` in each terminal to stop the servers.

### Build and run automated tests

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
dotnet build SubmitCheck.slnx --no-restore
dotnet test SubmitCheck.slnx --no-build
```

## Roadmap

1. Verify the local application foundation.
2. Define the rule format and add manual entry, confirmation, and PDF extraction.
3. Add bounded ZIP inspection and the archive file tree.
4. Implement deterministic validation, reports, and revalidation.
5. Add end-to-end tests and CI. Evaluate optional AI extraction after the core workflow works.

See the [development roadmap](docs/DEVELOPMENT_ROADMAP.md), [product requirements](docs/PRODUCT_REQUIREMENTS.md), and [Git workflow](docs/DEVELOPMENT_WORKFLOW.md).

## Privacy and security

Phase 1 does not accept file uploads. For future phases, the project requires bounded processing, transient uploads, and no logging of submission contents. The ZIP inspector will guard against unsafe paths and excessive decompression without executing uploaded code or blindly extracting files to disk. External document processing will require explicit disclosure and consent.

## Current limitations

Phase 1 is a local connectivity demonstration. PDF processing, ZIP inspection, validation, reporting, and AI integration are planned. The health check reports whether the API responds to the frontend.

## Author

Muhammad Siddique · [msiddique-dev on GitHub](https://github.com/msiddique-dev)
