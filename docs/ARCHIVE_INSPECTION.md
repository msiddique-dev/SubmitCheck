# ZIP archive inspection

Confirm a checklist and choose **Continue to submission**. The React workspace sends one selected archive through the same-origin Vite proxy to the ASP.NET Core API. Checklist rules stay in the browser. Inspection reports archive metadata and findings. [Validation](VALIDATION_ENGINE.md) compares the confirmed checklist with that metadata in the browser.

## API

`GET /api/archives/limits` returns `{ "maxArchiveBytes": 20971520 }` with the active compressed upload limit.

`POST /api/archives/inspect` accepts a `multipart/form-data` request with exactly one file part named `archive`. The original filename must be a safe basename ending in `.zip`. The API checks the bytes independently of the file extension and advertised content type.

```powershell
curl.exe --fail-with-body -F 'archive=@samples/generated/complete-submission.zip' http://127.0.0.1:5129/api/archives/inspect
```

Successful responses use HTTP `200` and `Cache-Control: no-store`.

| Response field | Meaning |
| --- | --- |
| `archiveName`, `archiveSizeBytes` | Accepted original basename and measured compressed upload size |
| `fileCount`, `folderCount`, `expandedBytes` | Regular files, distinct explicit or inferred folders, and actual uncompressed regular-file bytes |
| `extensions` | Objects with `extension` and `fileCount`. Extensions are lowercase final suffixes, including a leading dot, or `null` when there is no suffix. A leading dot alone, as in `.gitignore`, does not start an extension. |
| `entries` | Objects with `path`, `filename`, `extension`, `sizeBytes`, `isDirectory`, `isEmpty`, `isNestedArchive`, and nullable `duplicateGroupId` |
| `emptyFiles` | Relative paths of regular files with zero expanded bytes |
| `duplicateGroups` | Objects with response-scoped `id` and member `paths` |
| `warnings` | Objects with `code`, `message`, and nullable `path`, for example `nested_archive` and `no_files` |

The root is excluded from the folder count. A folder inferred from `src/nested/file.cpp` can also have an explicit ZIP entry and is counted once. Directory nodes have zero bytes and are excluded from empty files, extension counts, and duplicate groups. Both paths and name components are checked before display. The API rejects absolute paths, backslashes, traversal, control and bidirectional formatting characters, reserved names, file/folder conflicts, and collisions after case folding or Unicode NFC normalization. It preserves the original spelling of accepted relative paths.

## Resource limits and memory

Use the `ArchiveInspection` configuration section or the corresponding environment variables, such as `ArchiveInspection__MaxUploadBytes`. Values are startup validated. MiB units are binary.

| Setting | Default |
| --- | ---: |
| `MaxUploadBytes` | 20 MiB |
| `MaxExpandedBytes` | 100 MiB |
| `MaxFileBytes` | 20 MiB |
| `MaxEntries` | 1,000 physical ZIP records |
| `MaxFolderDepth` | 20 folders |
| `MaxTreeNodes` | 4,000 files and explicit or inferred folders |
| `MaxConcurrentInspections` | 2 active requests per API process |
| `TimeoutSeconds` | 45 seconds for upload and inspection |

The app limits complete request size to compressed upload size plus 64 KiB of framing, subject to any stricter host limit. Multipart headers, individual path segments (255 UTF-16 code units), and full paths (1,024 code units) are also bounded. The input is kept in a growing, request-scoped memory stream for the ZIP reader's seeking requirements. Its capacity can exceed the bytes written. The endpoint reads multipart sections directly and does not use `IFormFile`, `Request.Form`, or disk-backed form buffering. The app writes no uploaded file to disk. A separately configured host or reverse proxy could buffer requests before the app receives them.

The inspector bounds the physical central directory before `ZipArchive` materializes entries. It checks local headers against that directory, then reads each entry in small chunks, enforcing declared and observed expansion limits. CRC-32 and measured length detect damaged entry data. SHA-256 and measured length group matching regular files, including identical empty files. Digests and contents stay internal. No archive entries are extracted or executed. Nested archive extensions are flagged and their payloads are not opened as archives.

The browser retains metadata in memory when switching between workspace steps. It keeps a rejected upload only while a retry is available. Refreshing or leaving the workspace clears that state. Browser storage retains the checklist and its confirmation.

## Errors and limitations

Controlled failures return `{ "code": "…", "message": "…" }` without internal paths or stack traces. `400` covers invalid multipart fields, names, paths, unsupported ZIP features, encryption, and corrupt data. `415` indicates the wrong request type. `413` indicates a size, count, or depth limit. `408` indicates the inspection deadline and `503` indicates all inspection slots are busy. A disconnected client cancels work and frees the slot. The browser handles a host error without a JSON body as a generic upload failure.

The inspector supports single-volume, ordinary ZIPs with UTF-8-compatible entry names and stored or Deflate-compressed entries. Encrypted, split, ZIP64-dependent, self-extracting, and legacy non-UTF-8 archives are outside this version. It also rejects unsupported entry types such as symbolic links. Nested archive detection is based on familiar filename extensions. The endpoint reports archive structure and findings without grading or evaluating the confirmed checklist.

References for the platform behavior are [ASP.NET Core file uploads](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads?view=aspnetcore-10.0) and [.NET ZIP and TAR guidance](https://learn.microsoft.com/en-us/dotnet/standard/io/zip-tar-best-practices).

ZIP inspection and PDF extraction also share a three-request process limit. Upload slots are acquired before multipart buffering. Saturated requests return HTTP 503. [Security review](SECURITY_REVIEW.md)
