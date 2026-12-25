# Learning notes

- **Components** are pieces of the page written as functions. `Home` renders the landing page, `Workspace` renders the checklist, and `RuleEditor` renders the entry form.
- **Props** are inputs passed from parent to child. The editor receives the rule being edited and a save callback. The rule list receives the array to render and receives editing callbacks only in editing mode.
- **State** is data that can change and cause the UI to update. The workspace keeps the current rules and confirmation together. The editor keeps unfinished input in separate draft state.
- **Hooks** give components React features. `useState` remembers values between renders, `useEffect` connects to external systems such as the native dialog, and `useRef` lets the editor focus the field that needs correction. `useSyncExternalStore` listens for hash navigation.
- **Interfaces and unions** describe shapes in TypeScript. `RuleDraft` describes raw form input. Each rule `kind` points to a particular `config` shape in the discriminated union. Checking that a rule is `maxArchiveSize` lets TypeScript infer that `config.bytes` is available.
- **Form validation** happens before each save. The parser checks and normalizes text from the form. A second check compares the candidate with the other rules, catching duplicates and contradictions such as a minimum of three files paired with a maximum of two.
- **Browser storage** keeps a versioned JSON snapshot in `localStorage`. Loading validates the snapshot before use because saved JSON can be stale or corrupt. Clearing removes the key. If storage is blocked, the current tab can still edit the draft in memory.
- **HTTP and JSON** let the browser and API exchange data. `GET /api/health` asks for the current API status. HTTP `200` and the `ok` status make up the response contract for this project.
- **Vite** serves the frontend locally. Its proxy forwards paths starting with `/api` to ASP.NET Core and passes the response back to the browser.
- **ASP.NET Core minimal APIs** let you map an HTTP route directly to a handler. The health route gives you a small working example before you add file uploads.
- **Test types** answer different questions. Vitest checks how the client handles sample responses. xUnit sends a request to a hosted instance of the API. Opening the running page verifies the browser and proxy as well.
- **Deterministic validation** means the same archive and confirmed rules produce the same results. Treat extracted rules as candidates until the student confirms them.

## Follow a requirement through the editor

1. Choose a type and enter its values. For a minimum file count, the form keeps the extension and count as text.
2. Add the requirement. The parser normalizes `CPP` to `.cpp`, converts the count to an integer, and returns inline errors if either value is invalid.
3. Compare it against the existing list. If it fits, React displays the new list and the browser saves it as an unconfirmed draft.
4. Review and confirm the complete checklist. An add, edit, or delete clears that confirmation because the checklist has changed.

## Follow a ZIP through the application

1. **HTTP POST and multipart data.** React puts the selected `File` into `FormData` and uses `fetch` to send it. A POST carries the file in its request body. The browser supplies the multipart boundary so the server can find the file section.
2. **REST endpoint and dependency injection.** ASP.NET Core maps `POST /api/archives/inspect` to a minimal endpoint. The framework supplies its configured `ArchiveInspector` service. The endpoint handles HTTP and the service handles archive-specific work.
3. **Streams and asynchronous C#.** `ReadAsync` fills a reusable buffer one chunk at a time while supporting cancellation when a request is interrupted. The compressed ZIP needs bounded seekable memory because its directory lives at the end. Expanded file contents pass through a small buffer and are released as the inspector moves on.
4. **ZIP structure and duplicate identification.** The ZIP directory identifies entries and compression. The inspector checks those records, counts the bytes it actually reads, and checks CRC for corruption. Files with the same measured length and SHA-256 digest are grouped as duplicate content, even when their names differ.
5. **Frontend integration.** The API returns JSON with safe names, sizes, and findings. React builds the folder tree from that metadata. Loading, rejection, and success map to different UI states. The archive and inspection are cleared on refresh while the checklist can be restored.

## Follow a rule through validation

1. **Pure functions and business logic.** `validateArchive` receives rules and archive metadata and returns a report. Given the same inputs it returns the same report, which makes it deterministic. The function runs independently of how React displays the result.
2. **Discriminated unions.** A rule's `kind` tells TypeScript which configuration is available. A minimum count rule has an extension and a count. An archive filename rule has a filename.
3. **Filtering, counting, and mapping.** The engine groups regular file paths by extension and maps each rule to one result. The results view filters these results for display without changing the overall totals.
4. **State management.** React owns the input snapshots and discards old results when either input changes. An unchanged inspection can be reused when a student edits and reconfirms the checklist.
5. **Automated testing.** Small metadata fixtures let tests check exact count and size boundaries, mismatched names, advisory findings, and incomplete data. Real demo ZIPs can also be sent through ASP.NET and compared against the sample checklist.
6. **Time and space complexity.** The engine builds its lookup maps once, then evaluates each rule against them. Time counts operations as the number of entries and rules grows. Space counts the paths and results kept in memory.

## Turn a validation run into a report

1. **Reuse the result.** Validation produces the rule outcomes and totals once. Results reads that same data along with the archive size and the time the run completed.
2. **Build safe HTML.** Characters such as `<` and `&` in filenames must appear as text. The exporter replaces them with HTML entities before inserting them into the document.
3. **Download or print.** A Blob gives the browser a downloadable copy. A temporary frame presents the same HTML to the print dialog. The print stylesheet guides page breaks and the export includes every check independently of the screen filter.

## Turn assignment text into reviewed requirements

1. **Parse the PDF.** PdfPig reads the text already encoded in each page. A photo of text needs OCR or manual reading.
2. **Connect the browser and API.** A multipart POST carries the selected PDF to the application. The JSON response gives each extracted page a number so that the browser can point back to the right instruction.
3. **Recognize a pattern.** A regular expression describes an expected shape. In `Include at least 3 .cpp files.`, the expression captures the number and the extension. The browser converts those values into the same structured minimum-count rule used by manual entry.
4. **Confirm the interpretation.** Read the source and accept, edit, or dismiss each suggestion. Turn ambiguous instructions into manual rules when the intended meaning is clear. Confirm the checklist before validation.

## Review AI proposals before validation

1. **Define a contract.** A schema gives the model a fixed menu of rule types and fields. JSON is still untrusted input, so SubmitCheck validates the returned data independently.
2. **Verify the evidence.** The browser looks for each excerpt on the claimed page. That catches invented quotes and wrong pages. A reader still has to decide whether the proposed rule means what the assignment says.
3. **Keep the rule engine separate.** Once the user confirms a rule, the validator compares it with ZIP metadata in the usual way. The same confirmed inputs produce the same report whether a person, a pattern, or an LLM suggested a rule.
