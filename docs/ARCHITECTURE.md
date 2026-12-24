# Architecture

## Application and API

The frontend is a React and TypeScript application served by Vite in development. Tailwind CSS supplies utilities and shared tokens, Lucide supplies icons, and the application serves Inter locally. The backend is one .NET 10 ASP.NET Core application. Both development servers bind to the local machine using `127.0.0.1`.

The frontend sends `GET /api/health` to its own origin on port `5173`. Vite forwards `/api` requests to ASP.NET Core on port `5129`. The API returns HTTP `200` with JSON `{"status":"ok"}`. The page displays a connected status only after checking both the HTTP response and the JSON payload. Using the Vite proxy keeps the browser request on the same origin during development. A future deployment needs its own routing for `/api`.

Vitest covers how the frontend interprets the response. xUnit and ASP.NET Core's test host exercise the real health route in memory. The running development servers can also be checked through the browser.

## Requirements workspace

- `App.tsx` uses the URL hash for simple navigation between the home page and workspace. Home section links remain regular anchors.
- `Workspace.tsx` owns the rule list, confirmation, and active view. `RuleEditor.tsx` uses a native dialog and renders fields for the selected type. `RuleList.tsx` renders the same requirements in editing and review modes.
- `rules.ts` parses drafts into typed rules and checks rule sets for duplicates and contradictions. `requirementState.ts` applies edits, confirmation, and versioned storage. These functions can be tested independently of the page.
- The browser saves only requirement data and confirmation. A corrupted or incompatible snapshot opens an empty workspace with an explanatory notice. The editor can still operate in memory if storage is unavailable. Submission is available only after confirmation, and inspection metadata stays in the workspace's React state during step navigation. The archive is never included in the stored checklist.

See [Validation rules](VALIDATION_RULES.md) for the contract and semantics.

## Archive inspection

`Submission` handles file selection and shows progress. `useArchiveSession` manages the pending request, retry, and inspection across workspace steps. `archiveApi.ts` creates the multipart request. `ArchiveExplorer` renders the server metadata as a folder tree and findings.

The API registers one `ArchiveInspector` service with validated limits and a shared concurrency gate. `ArchiveEndpoints` reads the multipart body directly into bounded temporary memory. `ZipLayout` checks structure before allocating ZIP entries. `ArchiveInspector` streams the entries, measures their size, verifies CRC, and computes SHA-256 digests for duplicate grouping. See [Archive inspection](ARCHIVE_INSPECTION.md) for the full API and memory model.

## Validation

`validateArchive` is a pure TypeScript function over confirmed rules and the in-memory inspection. It indexes filenames, folders, and extension matches, then returns one result per rule and an overall status. `Workspace` invalidates the report when its inputs change. `ValidationView` displays counts, filters, and corrections. The API is unchanged and rerunning validation does not upload the ZIP again. See [Validation engine](VALIDATION_ENGINE.md) for details.

## Results and export

The Results route reads the same run as Validation, with the compressed size, archive notices, and timestamp captured for that run. The shared view displays the live checklist and filters. `reportDocument.ts` builds a self-contained, escaped HTML document from the full run. Download uses a temporary Blob URL, and printing uses a temporary browser frame. Both reuse the engine's output. [Validation reports](VALIDATION_REPORTS.md)

## Planned data flow

1. Read the instruction PDF within resource limits and return candidate rules and their source excerpts.
2. Confirm the rule set in the frontend, with manual entry available.
3. Inspect the ZIP using `System.IO.Compression` and pass bounded archive metadata and confirmed rules to the validator.
4. Return check results and correction suggestions for display and download.

Keep the backend as a single project until a concrete need calls for more structure. Evaluate PdfPig for .NET 10 and text-based PDFs when PDF ingestion begins. Keep extraction and rule evaluation separate so the validation result is reproducible from the same archive and confirmed rules. Any external AI provider requires a deliberate consent step before receiving document content.
