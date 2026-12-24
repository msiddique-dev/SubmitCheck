# Validation reports

In the workspace, run validation and select **View report**. Results shows the archive filename and compressed size, the time validation ran, and counts from the completed checklist. Required fixes come first, followed by unresolved checks, optional advice, and passed checks. Archive inspection notices have their own section. To revise the inputs, return to Requirements or use **Replace archive** in Submission.

## Export formats

- **Download HTML report** saves a self-contained document with inline styling. It works offline in a browser. The export shows all rule outcomes and related paths regardless of the active screen filter.
- **Print / Save as PDF** opens the browser print dialog with the same complete document. Choose Save as PDF as the destination if your browser supports it. Paper size, margins, page headers, and pagination depend on browser and printer settings. Long text wraps, and print styling keeps short checks together where space permits.

The screen displays the validation time in the browser's local time zone. The exported document uses the original UTC timestamp. Results and exports use the outcome counts, status, and rule details already produced by the engine. They include the archive's compressed size and inspection notices from the same run.

## State and privacy

The workspace keeps the result in memory and ties it to the confirmed checklist and inspected archive. An edit, replacement, or removal invalidates the result. Reconfirm and rerun the checklist to generate a new report from the existing inspection. Refresh clears the inspection and report while preserving saved requirements.

The browser creates the HTML and print document locally. The exporter includes report metadata, rule values, and relevant filenames and paths. It escapes these fields and embeds no scripts, external resources, file contents, or server internals. Once you download or print a report, that copy is yours to retain or share and can still contain names from your submission.

The report describes configured packaging checks. Academic correctness, marks, security, and acceptance require separate review. Identical file contents are a prompt to review whether each file is needed.
