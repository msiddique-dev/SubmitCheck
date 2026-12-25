# PDF requirement extraction

Open **Requirements**, then choose **Upload PDF** or **Add requirement**. After uploading a text-based assignment PDF, inspect the extracted pages and review the suggestions. Accept a clear suggestion, edit it in the regular rule editor, or dismiss it. Other extracted lines stay available for manual review. Use **Add a rule from this line** when an instruction needs interpretation. Review and confirm the resulting checklist before using it to validate a ZIP.

## API and library

`GET /api/documents/limits` returns `maxPdfBytes`. `POST /api/documents/extract` accepts one `multipart/form-data` file field named `document`, with a safe `.pdf` basename. Successful responses use `Cache-Control: no-store` and include the following fields.

| Field | Meaning |
| --- | --- |
| `filename`, `sizeBytes` | Original basename and measured upload size |
| `pageCount` | Number of pages in the PDF |
| `pages` | Extracted text with one-based `number` and `text` fields for each processed page |
| `warnings` | Objects with `code`, `message`, and optional `page` |
| `status` | `extracted`, `partial`, or `no_text` |

If the character cap is reached, the API keeps only complete lines up to that point and returns `partial`. Empty or image-only pages produce `no_page_text` warnings. A document without readable text returns `no_text`. Errors contain only `code` and `message`. Common statuses are `400` for multipart or filename errors, `413` for upload or page limits, `415` for the wrong content type, `422` for an unreadable, encrypted, or unsupported PDF, `408` for timeout, and `503` when extraction slots are busy.

The API pins [PdfPig 0.1.16](https://www.nuget.org/packages/PdfPig/0.1.16), a stable Apache-2.0 release. The .NET 10 build selects its `net9.0` assets, whose package target declares no additional NuGet dependencies. PdfPig reads the existing text layer with content-order extraction. Text order and line boundaries can differ from the original layout, especially in tables and columns. The student should compare the suggestions with the original assignment. [PdfPig documentation](https://github.com/UglyToad/PdfPig)

## Resource limits and privacy

| `PdfExtraction` setting | Default |
| --- | ---: |
| `MaxUploadBytes` | 10 MiB |
| `MaxPages` | 50 |
| `MaxCharacters` | 100,000 UTF-16 code units |
| `ConcurrentRequests` | 2 per API instance |
| `TimeoutSeconds` | 20 for upload and extraction combined |

Set these values with ASP.NET configuration, for example `PdfExtraction__MaxPages=25`. The endpoint bounds multipart framing and reads the PDF into temporary application memory. The API passes the bytes over a local pipe to a child process of the same framework-dependent .NET application. The worker uses a 256 MiB managed GC heap limit. That setting excludes native allocations. A timeout or disconnected request terminates the worker. The worker checks page count before walking pages and caps text returned to the browser. PdfPig can allocate page objects and decoded streams before the text cap applies. The worker is a resource boundary and runs under the application account.

The app writes no uploaded PDFs to disk and logs no document text. An upstream host may buffer requests independently. The app reads the page text layer and does not open attachments, run document actions or scripts, perform OCR, or fetch external references. Extraction and suggestions use no external AI service.

The browser holds the extracted pages, excerpts and pending suggestions in memory while in the Requirements stage. Accepted rules persist with only the PDF basename and one-based page reference alongside regular rule fields. The loader accepts version 1 checklists and saves new edits using version 2. To clear a source reference, delete that requirement or clear the checklist. Replacing a PDF prompts before clearing previous PDF-derived rules. If you confirm replacement, those rules are cleared when the new upload starts, and unrelated manual and sample rules remain. Validation and report exports use the configured rules and results.

## Suggestion patterns

The frontend scans complete lines in page order using anchored regular expressions. Suggestions retain the actual extracted line and page number, then go through the normal rule parser. The table shows common matching instructions.

| Rule | Supported example |
| --- | --- |
| Exact ZIP filename | `Name the ZIP as 23F-1234_A4.zip.` |
| Required filename | `Include README.md.` |
| Required extension | `Include a .pdf file.` |
| Minimum file count | `Include at least 3 .cpp files.` |
| Maximum file count | `Include at most 6 .cpp files.` |
| Maximum archive size | `Maximum ZIP size: 10 MB.` |
| Forbidden extension | `Do not include .exe files.` |
| Required folder | `Include the folder src.` |
| Empty file restriction | `No empty files.` |
| Duplicate file restriction | `No duplicate files.` |

The size parser distinguishes decimal KB, MB and GB from binary KiB, MiB and GiB. It accepts bytes and precise size values that convert to whole bytes. Placeholder names, alternatives, unsupported prose, and conflicting proposals require manual review. A contradiction inside the suggestions blocks one-click acceptance, and the existing editor checks conflicts with the current checklist. The review list is limited to 200 lines. The extracted text panel still shows all text returned by the API.

## Synthetic fixtures

Run `py -3.14 samples/generate_pdf_demos.py` on Windows, or use `python3` with ReportLab and Pillow. The output directory `samples/pdf-generated/` is ignored by Git.

| Fixture | Expected result |
| --- | --- |
| `straightforward.pdf` | Ten supported suggestions on page 1 |
| `multiple-pages.pdf` | Four suggestions with source references across two pages |
| `missing-instructions.pdf` | Readable prose with zero suggestions |
| `ambiguous-filename.pdf` | Two clear suggestions and a roll-number filename for manual interpretation |
| `conflicting-counts.pdf` | Two file-count candidates that require clarification |
| `unsupported-instructions.pdf` | Alternate formats, signature and deadline stay available for review |
| `scanned.pdf` | `no_text` and a page warning |
| `mixed-pages.pdf` | One readable page, one image-only page, and `partial` status |

PDF and ZIP uploads share three active slots per API process. The PDF worker receives an allowlisted startup environment. It runs under the API operating system identity, with a managed heap limit and a request deadline. [Security review](SECURITY_REVIEW.md)
