# Development roadmap

1. **Complete · Foundation.** Scaffold the frontend, API and tests. Establish local API communication and verify both builds.
2. **Complete · Manual requirements.** Provide the home page, workspace, ten rule types, fictional sample, local drafts, and validation before confirmation.
3. **Complete · ZIP inspection.** Provide bounded multipart upload, archive metadata, a file tree, and inspection findings. Keep assignment-rule matching separate from inspection.
4. **Complete · Deterministic validation.** Apply all ten confirmed rules to inspected archive metadata. Display outcomes, corrections, and related paths, and rerun after edits without reuploading.
5. **Complete · Reporting.** Present a prioritized correction checklist in Results and export the full report as offline HTML or through browser printing.
6. **Complete · PDF requirements.** Extract readable text with PdfPig under resource limits. Show conservative suggestions and source excerpts for student review.
7. **Complete · Optional AI extraction.** Review keyless JSON imports or proposals from the guarded provider adapter. Verify evidence before editing or accepting suggestions. Use fictional cases to evaluate a model when authorized. [Evaluation procedure](AI_EVALUATION.md)
8. **Complete · MVP release readiness.** Bound shared upload resources, review dependencies, verify primary workflows, benchmark synthetic workloads, and add CI. Live model evaluation and public deployment checks remain separate from the local MVP. [Release checklist](RELEASE_CHECKLIST.md)
9. **Complete · Production packaging.** Publish the React build and API on one origin, smoke-test the published application on Ubuntu, and document hosting constraints. [Deployment guide](DEPLOYMENT.md)
10. **Complete · v1.0.0 release.** Publish the verified local package and document the product for portfolio and interview use. [Release notes](RELEASE_NOTES_v1.0.0.md) · [Interview guide](PROJECT_INTERVIEW_GUIDE.md)
