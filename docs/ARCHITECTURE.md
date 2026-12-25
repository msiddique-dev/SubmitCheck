# Architecture

## Application and API

The frontend is a React and TypeScript application served by Vite in development. Tailwind CSS supplies utilities and shared tokens, Lucide supplies icons, and the application serves Inter locally. The backend is one .NET 10 ASP.NET Core application. Both development servers bind to the local machine using `127.0.0.1`.

The development frontend sends `GET /api/health` to its own origin on port `5173`. Vite forwards `/api` requests to ASP.NET Core on port `5129`. The API returns HTTP `200` with JSON `{"status":"ok"}`. The page displays a connected status after checking both the HTTP response and the JSON payload.

The production package places the React build in ASP.NET Core's `wwwroot`. One origin serves both the static frontend and `/api`. The browser handles workspace hash routes, and unknown API or asset paths retain HTTP 404. [Production packaging](DEPLOYMENT.md)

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

## Instruction PDFs

The PDF endpoint streams one bounded upload into memory, then passes it to a time-limited PdfPig worker. The API returns text with page references. The frontend matches clear lines to draft rules and shows the source alongside each suggestion. Users confirm the final checklist in the same editor used for manually added rules. Only accepted rule data and source references enter browser storage. [PDF extraction architecture and API](PDF_REQUIREMENT_EXTRACTION.md)

The backend stays a single project. Extraction and validation run as separate operations, so the same inspected archive and confirmed rules reproduce the same validation outcome.

ZIP inspection and PDF extraction share three admission slots per API process in addition to their endpoint-specific limits. Requests acquire a slot before buffering, and cancellation releases it. PDF workers receive a small runtime environment. The public API surface is designed for same-origin requests. [Security review](SECURITY_REVIEW.md)

## Optional AI extraction

The AI review panel owns an ephemeral document session. It can assemble a local prompt from the shared schema or send the numbered text pages to a guarded application endpoint after consent. The endpoint calls an injected requirement provider and validates the candidate response against the schema and cited pages. The browser checks both modes against the same contract, applies the existing rule parser and conflict checks, and sends only explicitly accepted or edited rules to the checklist. PDF replacement unmounts review, cancels pending work, and creates a new session. [AI extraction architecture](AI_REQUIREMENT_EXTRACTION.md)
