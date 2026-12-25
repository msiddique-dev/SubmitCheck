# AI extraction evaluation

The [24 fictional cases](../samples/ai-evaluation.json) cover each rule type and include paraphrases, multiple requirements, ambiguities, conflicting counts, hypothetical examples, unrelated academic text, unsupported checks, decimal and binary sizes, embedded instructions, and assignments with no submission requirements.

Each case specifies numbered pages, expected rules, and expected unresolved instructions. Expected rules give the rule kind, original configuration and source page. Expected unresolved instructions include a source excerpt and the reason a student needs to review it.

## Repeatable procedure

Generate a self-contained batch prompt and JSON schema after installing frontend dependencies. The batch prompt contains only the fictional inputs. Keep the expected answers in the repository dataset and save the model response as JSON.

```powershell
node frontend/scripts/ai-evaluation.mjs prepare .local/review/phase-8/ai-evaluation
node frontend/scripts/ai-evaluation.mjs score .local/review/phase-8/ai-evaluation/response.json
```

The scoring command uses the application importer and reports per-case outcomes plus aggregate precision and recall. It reports whole-case importability separately from individual proposal scores. Unresolved counts match supporting excerpts against the rubric's ambiguous, conflicting, and unsupported categories. The explanation still needs human review. Missing case IDs are counted as missing outcomes.

1. Pin the commit, model name or snapshot, configuration, and evaluation date. Use only the fictional case data. Request authorization before a test that may cost money.
2. Run the cases independently. Create a fresh UUID per case, combine it with that case’s pages, and use the repository prompt and version 1 schema. Save the exact response and any failure code with the case ID. For direct mode, send only the case’s source and explicit consent through the guarded endpoint.
3. Apply the actual application import checks. Record contract failures and citation failures separately. A rejected response has no usable proposals. Record the incorrect page or quote for each evidence failure.
4. Compare each proposal’s canonical configuration and source page against the expected rules. Apply the normal rule parser to values, using exact byte conversion for size limits. Treat a required extension and a minimum count of one for that extension as equivalent, and count each expected rule at most once. Mark unsupported, duplicate, incorrect, or ungrounded proposals as incorrect. A missing supported rule is a miss even when an unresolved item mentions it.
5. Review unresolved items separately. Compare the cited instruction and reason rather than requiring identical explanation wording. Count incorrect or invented unresolved items separately from rule metrics.
6. Record correct, incorrect, missed, evidence failure, and unresolved counts for each case before totaling them. Report micro precision as correct divided by correct plus incorrect, and micro recall as correct divided by correct plus missed. Report an undefined quotient as unavailable. Keep request failures visible in the results and report any repeated runs separately.

## Results

No live model evaluation was performed. The 24-case rubric was checked against the importer and contains 18 supported rules and seven expected unresolved instructions. An empty-response tool check confirmed that the scoring command counted all of those as missed. Model accuracy, precision, and recall remain unmeasured. Automated provider tests use scripted responses and fictional credentials.
