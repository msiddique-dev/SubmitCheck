# Development workflow

Keep `main` stable and build new features on descriptive branches. Use a pull request for substantial changes so the diff, testing, and scope can be reviewed before merging.

1. Start from the current `main` and create a branch such as `feat/manual-rule-editor`, `fix/health-retry`, or `docs/update-setup`.

   ```powershell
   git switch main
   git pull --ff-only
   git switch -c feat/manual-rule-editor
   ```

2. Keep each commit focused and use a conventional message such as `feat: add manual rule editor` or `test: cover invalid rule inputs`. Before committing, inspect `git status` and `git diff --cached`. Keep generated output, local caches, credentials, and private submissions out of Git.

3. Run the relevant build and tests from the [README](../README.md). For changes that span the frontend and API, run both suites and verify the affected workflow locally.

4. Publish the feature branch with `git push -u origin HEAD`. For substantial changes, open a pull request against `main` and summarize what changed, how you verified it, and any remaining limitations. Review the diff and checks before merging, including when working alone.

5. Use additional commits to correct a shared branch. Never force-push shared branches. Keep the README and roadmap aligned with verified behavior and describe unfinished work as planned or in progress.
