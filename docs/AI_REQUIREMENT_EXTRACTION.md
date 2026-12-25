# AI requirement extraction

## Use the workspace

Upload an instruction PDF in Requirements. Review the built-in pattern suggestions or open **Optional AI-assisted extraction**. Generate and read the prompt, then copy it to a service of your choice if you have permission to share the extracted text. Paste the returned JSON or choose a `.json` file. Review the excerpts, then accept, edit, or dismiss the proposals and confirm the checklist. Unresolved instructions can be addressed using the regular editor.

Direct AI analysis is available when the operator configures it. It sends numbered extracted text pages to OpenAI after the user grants consent and supplies the separate application access code. Manual entry, sample rules, pattern suggestions, ZIP validation, and reports are available independently of the provider.

## Contract and review

[The version 1 schema](../frontend/src/documents/ai-contract.v1.json) is shared by the keyless prompt, the browser validator, and the OpenAI request. An object contains `version`, an echoed `documentId`, `proposedRules`, and `unresolvedInstructions`. Every item has a one-based `page`, a contiguous original `excerpt`, and an `explanation`. Proposed rules also have a supported `kind` and its exact `config` fields.

| Rule kinds | Configuration |
| --- | --- |
| `archiveName`, `requiredFilename` | `filename` |
| `requiredExtension`, `forbiddenExtension` | `extension` |
| `minCount`, `maxCount` | `extension` and integer `count` |
| `maxArchiveSize` | Decimal string `amount` and explicit `unit` |
| `requiredFolder` | Relative `path` |
| `emptyFiles`, `duplicateFiles` | Empty object |

The units are `bytes`, `KB`, `MB`, `GB`, `KiB`, `MiB`, and `GiB`. The shared size parser converts a positive decimal with up to six fractional digits into exact whole bytes before using the standard rule parser.

Evidence matching uses Unicode NFC, collapses each whitespace run to a space, trims leading and trailing whitespace, and preserves case and punctuation. Each excerpt must occur on the cited page. An invalid item rejects the response so the user can correct and retry. The UI uses the existing rule parser for field values and the existing checklist checks for duplicates and contradictions. Users can edit a conflicting proposal or dismiss it. Evidence matching establishes the presence of a quote. The user verifies its interpretation.

The document ID changes when a replacement PDF loads, even with the same filename. The UI clears the prior review and cancels an active direct request when the document is replaced or the Requirements step unmounts. Accepted rules preserve filename, page, and AI provenance using the existing browser storage format.

## Prompt and provider

[The extraction prompt](../frontend/src/documents/ai-prompt.txt) defines a restricted task. It treats assignment text as untrusted data and asks the model to preserve explicit values, cite sources, and route ambiguous, conflicting or unsupported instructions to manual review. Direct calls put the source JSON in the Responses API input and rules in its separate instructions field. Keyless prompts display the schema and a separately labeled source JSON section. Prompt injection remains possible. The independent schema and evidence checks, limited rule types, and mandatory human review constrain what can reach the checklist.

The server exposes `GET /api/documents/ai/status` and `POST /api/documents/ai/extract`. The provider interface returns a JSON candidate. The OpenAI adapter uses the Responses API with strict `text.format` Structured Outputs. It provides no tools, requests `store: false`, and checks completed output, refusals, and incomplete responses. The endpoint returns controlled error messages for invalid credentials, rate limits, timeouts, invalid output and provider failures. [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

## Enable direct requests

Set these environment variables in the API process environment, using your normal secret management. Restart the API after configuration changes.

| Variable | Purpose |
| --- | --- |
| `AiExtraction__Enabled` | Set to `true` to opt in |
| `AiExtraction__Model` | Model available to your project that supports Responses API Structured Outputs |
| `AiExtraction__ApiKey` | Server-side OpenAI API key |
| `AiExtraction__AccessToken` | Separate high-entropy operator access code of 24–256 printable non-space ASCII characters |

The server remains unavailable by default or when these settings are incomplete. The OpenAI key stays on the server. Share the application code only with authorized operators and use HTTPS if traffic leaves the local machine.

The source is capped at 48 KiB of serialized page data. The request and candidate JSON are each capped at 64 KiB, and at most 40 proposals and 40 unresolved items are accepted. The direct provider envelope is capped at 256 KiB. A direct request has a 25-second deadline, a 4,000-output-token ceiling, and no automatic retries. An authenticated process can run one request at a time, with up to four requests per UTC minute and 40 per UTC day across all clients. These in-memory limits reset on restart and apply independently per instance. Provider charges depend on the chosen model and usage. Manage project spending and deployment-wide limits separately if operating multiple instances.

## Privacy and limitations

PDF bytes go to SubmitCheck for temporary extraction. Direct mode sends page text and page numbers, a temporary document ID, and the extraction instructions to OpenAI. Upload filenames, PDF bytes, ZIPs, archive contents, and the checklist are excluded from provider requests by construction. Extracted text itself can contain private information. The endpoint requests no provider-side response storage, and the provider’s own processing and retention terms still apply. Users choosing a third-party service should review its terms before sharing the prompt.

SubmitCheck does not persist page text, prompts, returned JSON, or access codes. Accepted rules store their configuration and PDF source reference. The application uses static error messages without logging provider bodies or document text. Scanned pages require manual review, partial extraction can omit requirements, and the size limits can make AI unavailable for long documents. A matching excerpt can support a wrong interpretation, and validation checks archive packaging only.

[Evaluation dataset and procedure](AI_EVALUATION.md)
