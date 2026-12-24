# Deterministic validation engine

The browser runs validation after a confirmed checklist and successful ZIP inspection are available. `validateArchive` in `frontend/src/validation/engine.ts` is a pure TypeScript function. It receives a rule list and the existing `ArchiveInspection` response, then returns a report. It has no React, storage, network, or ZIP-reading operations. The Phase 3 inspection contract already supplies everything the ten rules need.

## Rules and matching

| Rule | Data and comparison |
| --- | --- |
| Exact archive filename | Compare the accepted ZIP basename including `.zip`. |
| Required filename | Find a regular file with the exact basename anywhere in the ZIP. |
| Required file extension | Find at least one regular file with the normalized final extension. |
| Minimum file count | Count regular files of the given extension and require an inclusive minimum. |
| Maximum file count | Count regular files of the given extension and require an inclusive maximum. |
| Maximum archive size | Compare the measured **compressed** ZIP byte size against an inclusive limit. |
| Forbidden extension | Require zero regular files of the given extension. |
| Required folder | Match the complete path from the ZIP root to an explicit or inferred directory row. |
| Empty file detection | Find regular files whose measured uncompressed size is zero bytes. |
| Duplicate content detection | Use the inspector’s SHA-256 and length-based duplicate groups and their corresponding file references. |

Names and paths use NFC normalization and lowercase comparison. There is no substring or wildcard matching. Dotted folder names never count as files. The backend supplies final extension metadata, so `report.final.pdf` matches `.pdf`, `report.pdf.bak` matches `.bak`, and root-level `.gitignore` has no extension. Nested archives count as outer ZIP file entries when relevant to a rule. Their internals do not enter the file index. Merely detecting a nested archive is an inspection notice, with no independent effect on validation status.

One assignment MB is 1,000,000 bytes. The application upload cap uses binary MiB and applies earlier, during upload. A displayed size is derived from the exact byte count used in comparison. The API verifies archive structure and measures file sizes. Phase 4 checks the `.pdf` extension when requested by a rule and does not assess the PDF contents or format.

## Results and precedence

Every input rule produces one `RuleResult` with its ID, type, label, severity, outcome, expected value, actual value, explanation, optional suggested correction, and relevant paths. One forbidden-extension rule covering three offending files still counts as one rule result. The file paths are available separately. Duplicate groups remain viewable at Submission.

| Outcome | Meaning |
| --- | --- |
| `passed` | Observed metadata satisfies the rule. |
| `required-fix` | An `error`-severity requirement was not satisfied. |
| `advisory` | A `warning`-severity requirement was not satisfied. |
| `unresolved` | Metadata is missing or inconsistent for that rule, or the kind is unknown to the engine. |

Overall status uses this order: required fixes, unresolved checks, advisory findings, then all passed. A report with required fixes and unresolved checks retains both counts. An empty rule list has no passing status, and the workspace requires a non-empty confirmed checklist before running. The four outcome totals sum to the evaluated rule count. A passed checklist covers the configured packaging checks. Academic quality, marks, and acceptance are outside its scope.

## State and complexity

The workspace holds a report tied to the exact inspected archive and rules used to compute it. Editing or replacing the checklist clears the report and confirmation. Selecting, canceling, or removing an archive clears the previous report. The archive upload hook aborts older requests and ignores their results. The workspace also checks input identity before displaying any report. Reconfirming and rerunning against the same inspection avoids another upload. Refresh retains the saved checklist and discards the inspection and report.

For `E` archive entries, `G` duplicate-group path references and `R` rules, indexing and evaluation take `O(E + G + R)` time assuming average constant-time map operations and treating path strings as bounded. Memory is `O(E + G + R)`. Rendering related paths depends on how many are shown, since the same path can help explain multiple different rules.

## Demonstration scenarios

Run `py -3.14 samples/generate_validation_demos.py` on Windows, or use `python3` with ReportLab installed. This makes the ten scenario directories under `samples/validation-generated/`. Each ZIP is fictional and ignored by Git. The generator makes a deterministic one-page PDF for the report entry. See [sample setup and expected results](../samples/README.md).
