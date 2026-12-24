# Product requirements

SubmitCheck is being developed as a local-first tool for university students who want to check that an assignment ZIP follows its submission instructions. In the planned workflow, students will supply an instruction PDF and a completed ZIP, then review, edit and confirm the proposed requirements before running validation.

## MVP workflow

1. Upload an instruction PDF and extract text. Propose structured packaging rules with supporting excerpts. Allow students to add or edit rules manually, flag uncertainty and confirm the final set.
2. Inspect an uploaded ZIP. Show an interactive file tree with paths, file names, extensions, sizes, empty files and files with duplicate contents.
3. Apply deterministic checks for archive naming, required file names and extensions, file count bounds, archive size, forbidden extensions and required folder structure. Report empty files, duplicate contents and nested archives.
4. Show passed and failed checks, warnings, unresolved requirements and suggested corrections. Let students download the report and revalidate a revised ZIP.

Optional AI extraction uses a provider-independent interface and structured output. It proposes candidate rules only. The student confirms rules before the validation engine uses them. Keep manual extraction available and report provider failures honestly. The core workflow requires no paid service.

## Privacy and safety

- Never execute submitted code or blindly extract an archive to disk.
- Apply upload and processing limits. Account for unsafe archive paths and excessive decompression.
- Keep uploads transient and exclude their contents from logs.
- Treat PDF text as untrusted data and prevent AI from treating document text as instructions.
- Require explicit disclosure and consent before sending a document to an external service. Keep credentials out of Git.

The MVP excludes accounts, admin tools, payments, plagiarism detection, grading, code execution, LMS integration, cloud file storage and a database. Keep initial development local with a single API and no Docker or Kubernetes setup.

## Interface direction

Use a responsive light interface with accessible controls, Inter typography and Lucide icons. Use indigo `#4F46E5` for primary actions, `#F8FAFC` for the background, `#0F172A` for primary text and `#64748B` for secondary text. Give priority to the requirements, archive tree and validation results students need to act on.
