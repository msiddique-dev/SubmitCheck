# Development roadmap

1. **Foundation.** Scaffold the frontend, API and tests. Establish local API communication and verify both builds.
2. **Requirements.** Define the rule shape first. Add manual rule entry and confirmation, then evaluate PdfPig with synthetic PDFs. Record source excerpts and surface requirements that need review.
3. **ZIP inspection.** Add bounded archive inspection and show a file tree. Check unsafe paths and decompression limits before reading entry contents.
4. **Validation and reporting.** Implement the deterministic checks and correction messages. Add report download and revalidation.
5. **Polish and verification.** Cover the main workflow with Playwright, check accessibility and add GitHub Actions when the repository is ready for CI.
6. **Optional AI extraction.** Add a provider adapter, structured proposals, explicit consent for external transmission and a manual fallback.
