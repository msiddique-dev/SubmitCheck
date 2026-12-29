# SubmitCheck interview guide

SubmitCheck helps students catch assignment ZIP packaging mistakes before submission. The user creates a checklist manually, accepts suggestions from a readable PDF, or imports AI-generated JSON for review. After confirmation, the API inspects the ZIP and returns metadata. The browser applies the confirmed rules and exports the report as standalone HTML or through browser printing.

## Code to walk through

| Area | Entry point |
| --- | --- |
| Production host and API routes | [Program.cs](../backend/SubmitCheck.Api/Program.cs) |
| Checklist, submission, validation, and results stages | [Workspace.tsx](../frontend/src/requirements/Workspace.tsx) |
| ZIP bounds, paths, and content checks | [ArchiveEndpoints.cs](../backend/SubmitCheck.Api/Archives/ArchiveEndpoints.cs), [ZipLayout.cs](../backend/SubmitCheck.Api/Archives/ZipLayout.cs), [ArchiveInspector.cs](../backend/SubmitCheck.Api/Archives/ArchiveInspector.cs) |
| PDF extraction and process lifetime | [PdfExtractionService.cs](../backend/SubmitCheck.Api/Documents/PdfExtractionService.cs), [PdfWorker.cs](../backend/SubmitCheck.Api/Documents/PdfWorker.cs) |
| AI proposal contract and validation | [ai-contract.v1.json](../frontend/src/documents/ai-contract.v1.json), [aiImport.ts](../frontend/src/documents/aiImport.ts), [AiEndpoints.cs](../backend/SubmitCheck.Api/Ai/AiEndpoints.cs) |
| Deterministic rule engine and export | [engine.ts](../frontend/src/validation/engine.ts), [reportDocument.ts](../frontend/src/validation/reportDocument.ts) |
| Build, tests, and production smoke check | [CI workflow](../.github/workflows/ci.yml), [verify-production.mjs](../scripts/verify-production.mjs) |

## Interview questions

1. **Which problem does SubmitCheck solve?** A student can submit complete coursework in a ZIP with the wrong name, a missing file, or a missing folder. SubmitCheck checks those packaging requirements against a user-confirmed checklist.
2. **How did you divide the application?** React handles navigation, checklist editing, validation and reporting. ASP.NET Core handles bounded ZIP inspection and PDF extraction. Keeping these separate gives the rule engine one stable input format regardless of how the rules were added.
3. **What does a complete user session look like?** Create or review rules, confirm them, upload a ZIP, review metadata, run validation, and export the result. A checklist edit invalidates the report and allows revalidation with the current inspection after reconfirmation.
4. **Why is routing based on URL hashes?** The browser can open workspace stages from the same HTML entry point. The production host serves the built page and assets from one origin, and unknown API paths retain ordinary HTTP 404 behavior.
5. **How are the REST endpoints organized?** `GET /api/health` checks availability. `GET /api/archives/limits` and `GET /api/documents/limits` expose upload limits. `POST /api/archives/inspect` and `POST /api/documents/extract` accept one multipart upload. The optional AI endpoint has separate status and extraction routes.
6. **How does the API handle client errors?** It uses short structured error codes and messages. Oversized uploads return 413, malformed ZIPs can return 400, unreadable PDFs can return 422, and upload saturation returns 503. Examples and boundary cases are exercised in integration tests.
7. **How do you avoid extracting hostile paths?** The inspector validates normalized archive paths and rejects traversal, unsafe segments, collisions, and unsupported entry kinds. Inspection never writes the archive's paths into the server filesystem.
8. **Why check the ZIP structure before opening it normally?** `ZipArchive` materializes central-directory entries. The precheck counts actual central records and validates local headers, positions and supported formats before that allocation.
9. **Is ZIP handling fully streaming?** The endpoint streams multipart data into a bounded in-memory buffer for compressed bytes because the inspector needs seekable ZIP data. It then reads each entry in chunks through a pooled buffer and checks declared and actual sizes. Expanded entries are not retained as buffers.
10. **How do concurrent uploads affect memory?** The ZIP and PDF endpoints each admit at most two requests by default and share three slots per API process. They acquire capacity before buffering and release it after processing, including cancellation. These limits reduce simultaneous work; actual native and total memory depend on the host.
11. **How do you identify duplicate archive files?** The inspector computes SHA-256 incrementally while reading file bytes and groups files by size and digest. It checks ZIP CRC separately for data integrity. An advisory asks the user to review identical files.
12. **Why launch a separate PDF process?** The same published DLL runs in extraction mode in a child process. The API sends input and receives results over pipes, applies a timeout and managed heap limit, and can terminate the worker on cancellation.
13. **What can PDF extraction read?** PdfPig extracts the existing text layer and preserves page numbers. Scanned pages without readable text require manual review. Encrypted files, excessive page counts and incomplete extraction have explicit feedback.
14. **How do built-in PDF suggestions work?** Conservative line patterns recognize explicit requirements and attach their source excerpts. The user accepts, edits, dismisses, or manually resolves each proposal.
15. **How does keyless AI import work?** The browser builds a prompt for the currently loaded document. The user chooses whether to share it with a model and can paste or upload the returned JSON. The app also works with manual rules and built-in patterns.
16. **How is direct AI different?** An optional server connector uses the OpenAI Responses API with Structured Outputs. It accepts a separate operator access code and requires consent. The API key stays server-side. Direct mode is disabled by default and has process-local quotas and time limits.
17. **What does the structured contract verify?** The versioned schema limits outputs to the ten rule types and their expected fields. The app checks values, checks that the response belongs to the current document, matches excerpts on the stated pages, and flags conflicts.
18. **Why does the user still confirm rules?** A sentence can exist on the cited page and still be interpreted incorrectly. Users resolve exceptions and ambiguity. They decide which rules are suitable for the assignment.
19. **What makes the validation deterministic?** `validateArchive` uses only the confirmed rules and inspected archive metadata. It indexes filenames, extensions and folders and evaluates each rule consistently. An LLM does not participate in this stage.
20. **How do reports stay safe and reusable?** The report builder escapes dynamic text and uses a restrictive content security policy. It produces self-contained HTML for downloading or printing the full report, independently of the active screen filter.
21. **What persists between sessions?** Browser storage retains the checklist, confirmation, and source references for accepted PDF rules. Extracted text, ZIP metadata, prompts and reports are session state unless the user explicitly downloads or shares them.
22. **How was the project tested?** Vitest checks editor state, validation semantics, parsing, safe export and UI behavior. xUnit exercises the API with synthetic ZIPs, PDFs and mock AI responses. Chrome verification covers the production workflows, and a smoke script launches the published DLL.
23. **What does CI/CD do here?** GitHub Actions runs locked installs, builds, and tests on Ubuntu. It publishes the application locally on the runner and smoke-tests it over loopback. The GitHub release is a separate reviewed publication step.
24. **How would you run the production app?** Publish the locked React build into ASP.NET Core's web root. Run the published DLL with the ASP.NET Core 10 runtime on loopback. The package uses relative API requests and needs one server process, which launches the PDF child as needed. [Deployment guide](DEPLOYMENT.md)
25. **What would you prioritize after the MVP?** Evaluate live model accuracy against the fictional rubric and measure peak memory under representative concurrent loads. Before exposing public uploads, verify OS-level worker isolation, HTTPS and ingress controls. Add OCR only if it is needed for the intended users.

For an interview, demo a failed submission and its corrected ZIP. Explain one design tradeoff from the code, such as the bounded compressed buffer or the choice to keep AI suggestions outside the deterministic validator. Describe AI assistance used during development and distinguish implementation verification from model evaluation.
