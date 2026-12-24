# Architecture

## Phase 1

The frontend is a React and TypeScript application served by Vite in development. Tailwind CSS handles styling through its Vite plugin, and Lucide supplies the placeholder icon. The backend is one .NET 10 ASP.NET Core application. Both development servers bind to the local machine using `127.0.0.1`.

The frontend sends `GET /api/health` to its own origin on port `5173`. Vite forwards `/api` requests to ASP.NET Core on port `5129`. The API returns HTTP `200` with JSON `{"status":"ok"}`. The page displays a connected status only after checking both the HTTP response and the JSON payload. Using the Vite proxy keeps the browser request on the same origin during development. A future deployment needs its own routing for `/api`.

Vitest covers how the frontend interprets the response. xUnit and ASP.NET Core's test host exercise the real health route in memory. The running development servers can also be checked through the browser.

## Planned data flow

1. Read the instruction PDF within resource limits and return candidate rules and their source excerpts.
2. Confirm the rule set in the frontend, with manual entry available.
3. Inspect the ZIP using `System.IO.Compression` and pass bounded archive metadata and confirmed rules to the validator.
4. Return check results and correction suggestions for display and download.

Keep the backend as a single project until a concrete need calls for more structure. Evaluate PdfPig for .NET 10 and text-based PDFs when PDF ingestion begins. Keep extraction and rule evaluation separate so the validation result is reproducible from the same archive and confirmed rules. Any external AI provider requires a deliberate consent step before receiving document content.
