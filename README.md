# SubmitCheck

[![CI](https://github.com/msiddique-dev/SubmitCheck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/msiddique-dev/SubmitCheck/actions/workflows/ci.yml?query=branch%3Amain)

**Check before you submit.**

Students can finish an assignment and still submit the wrong ZIP. SubmitCheck catches packaging mistakes such as a missing file, a misnamed archive, or an incorrect folder layout. Build a checklist, confirm the rules against the assignment, and inspect what passed or needs fixing.

[v1.0.0 release](https://github.com/msiddique-dev/SubmitCheck/releases/tag/v1.0.0) · [Deployment guide](docs/DEPLOYMENT.md) · [Project interview guide](docs/PROJECT_INTERVIEW_GUIDE.md)

## Features

- Ten configurable rule types with duplicate and conflict checks before confirmation.
- Temporary PDF text extraction with pattern suggestions and source page references.
- Keyless prompt copy and JSON import with evidence checks. Optional direct OpenAI analysis requires server credentials, operator access and consent. It is disabled by default. [AI extraction and configuration](docs/AI_REQUIREMENT_EXTRACTION.md)
- Bounded ZIP inspection with a folder explorer, empty-file checks, and duplicate-content detection.
- Deterministic browser validation with distinct required and advisory findings. Revalidate a confirmed checklist against the current inspection without reuploading.
- Standalone HTML reports and browser printing or Save as PDF. [Report workflow](docs/VALIDATION_REPORTS.md)

## Screenshots

The published app using fictional inputs. The mobile review uses a fictional JSON import.

![SubmitCheck home page](docs/images/production-home.png)

![PDF pattern suggestions showing their supporting assignment text](docs/images/production-pdf.png)

![Results showing the two missing required files in a fictional ZIP](docs/images/production-results.png)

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

## Run the release

Install the ASP.NET Core 10 runtime, download and verify the framework-dependent ZIP from the [release](https://github.com/msiddique-dev/SubmitCheck/releases/tag/v1.0.0), and extract it. Open PowerShell in the extracted folder.

```powershell
dotnet ./SubmitCheck.Api.dll --environment Production --urls http://127.0.0.1:5129
```

Open [the local app](http://127.0.0.1:5129/). Use a fictional sample or confirm your own rules before inspecting a ZIP. [Checksum and deployment instructions](docs/DEPLOYMENT.md) · [Fictional samples](samples/README.md)

### Build from source

Install Git, Node.js 24 with npm, and the .NET 10 SDK.

```powershell
git clone https://github.com/msiddique-dev/SubmitCheck.git
Set-Location SubmitCheck
dotnet restore SubmitCheck.slnx --locked-mode
dotnet publish backend/SubmitCheck.Api/SubmitCheck.Api.csproj -c Release --no-restore -p:IncludeFrontend=true -o .local/production
Push-Location .local/production
dotnet ./SubmitCheck.Api.dll --environment Production --urls http://127.0.0.1:5129
Pop-Location
```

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

## Privacy and security

Requirement drafts stay in browser storage and can be cleared from the workspace. ZIPs are sent to the application API for temporary processing. The app buffers the compressed archive in memory within the configured limits, streams each entry, and never executes uploaded programs or extracts entries to disk. Validation stays in the browser and uses the returned metadata. Reloading clears the inspection and its validation report.

Instruction PDFs also go to the application API for temporary processing. The extracted text stays in the current workspace session. Saved PDF rules retain their filename and page reference. [PDF privacy and limits](docs/PDF_REQUIREMENT_EXTRACTION.md)

Generating a prompt keeps extracted text in the current browser session. Sharing that prompt with an AI service is a separate user action. Direct analysis starts only after consent and operator access verification. [AI privacy and evidence checks](docs/AI_REQUIREMENT_EXTRACTION.md)

## Current limitations

PDF extraction uses the existing text layer. Scanned pages need manual review. AI proposals can omit or misinterpret instructions even when the excerpt matches, and live model evaluation remains pending. Academic correctness, marks, security, and acceptance require separate review. PDF output follows the browser's print settings. Public uploads require verified process isolation and ingress limits on the intended host. [AI evaluation](docs/AI_EVALUATION.md) · [Deployment decision](docs/DEPLOYMENT.md)

## Author

Muhammad Siddique · [msiddique-dev on GitHub](https://github.com/msiddique-dev)

[Development roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Security review](docs/SECURITY_REVIEW.md) · [Change history](CHANGELOG.md)
