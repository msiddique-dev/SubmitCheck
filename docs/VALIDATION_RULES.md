# Validation rule contract

The editor creates reviewable requirements. The [validation engine](VALIDATION_ENGINE.md) applies the semantics below to the confirmed checklist and inspected archive metadata.

Each `Rule` has an `id`, a `kind`, a human-readable `label`, a typed `config`, a `severity` and a `source`. The `kind` discriminates the union and determines the configuration. The editor displays `error` as **Required** and `warning` as **Advisory**. `source` records where the rule originated and currently supports `manual` and `sample`. Editing a sample preserves its origin. Sample rows are marked individually when manual and sample rules appear together. A future proposal source can add evidence and provenance without changing the configuration for existing kinds.

| `kind` | `config` | Meaning |
| --- | --- | --- |
| `archiveName` | `{ filename: string }` | The ZIP basename must match exactly, including its `.zip` suffix. |
| `requiredFilename` | `{ filename: string }` | At least one file with this basename must exist anywhere in the archive. |
| `requiredExtension` | `{ extension: string }` | At least one file must have this final extension. |
| `minCount` | `{ extension: string, count: number }` | The number of matching files must be at least `count`. |
| `maxCount` | `{ extension: string, count: number }` | The number of matching files must be at most `count`. |
| `maxArchiveSize` | `{ bytes: number }` | The uploaded ZIP size must be at most `bytes`, measured before decompression. |
| `forbiddenExtension` | `{ extension: string }` | No file may have this final extension. |
| `requiredFolder` | `{ path: string }` | The folder must exist at the given path relative to the ZIP root, explicitly or through entries under it. |
| `emptyFiles` | `{}` | Flag files whose uncompressed contents have zero bytes. |
| `duplicateFiles` | `{}` | Flag multiple file entries with identical uncompressed byte contents. |

## Normalization and limits

- Filenames are basenames and do not accept separators or Windows-reserved punctuation. Folder paths use forward slashes and reject empty segments, traversal, leading or trailing slashes, and backslashes. Matching uses lowercased, Unicode NFC-normalized text. The editor preserves the displayed casing of names and paths.
- An extension accepts an optional leading dot and starts with an ASCII letter or digit. Its body is at most 16 characters and may also contain `_`, `+`, or `-`. Stored extensions are lowercase with one leading dot. A final suffix starts at the last dot after the first character of a basename, so `bundle.tar.gz` has `.gz` and `.gitignore` has no extension.
- File counts are non-negative, safe integers with inclusive limits. Count file entries across all folders and exclude directory records. A zero maximum forbids all files of that extension.
- Sizes are positive integer bytes in the model. The form uses decimal MB, where 1 MB is 1,000,000 bytes, and accepts up to six decimal places.

## Rule-set checks

Rules with the same kind and normalized configuration are duplicates regardless of severity or source. A list cannot require two distinct exact ZIP names. A forbidden extension cannot be required directly, implied by a required filename, or subject to a positive minimum. Effective minimums use the largest minimum, any required extension, and the count of distinct required basenames for that extension. Effective maximums use the smallest supplied maximum. Contradictory limits block saving.

Confirmation applies to the entire non-empty rule list and is cleared after a successful add, edit, delete, replacement, or clear. The browser stores a versioned snapshot containing the rules and confirmation. Loading checks the version, values, and rule-set consistency before restoring it. Uploaded content is outside this contract.
