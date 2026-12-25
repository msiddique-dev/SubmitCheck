# AI extraction evaluation

The [24 fictional cases](../samples/ai-evaluation.json) cover each rule type and include paraphrases, multiple requirements, ambiguities, conflicting counts, hypothetical examples, unrelated academic text, unsupported checks, decimal and binary sizes, embedded instructions, and assignments with no submission requirements.

Each case specifies numbered pages, expected rules, and expected unresolved instructions. Expected rules give the rule kind, original configuration and source page. Expected unresolved instructions include a source excerpt and the reason a student needs to review it.

## Repeatable procedure

1. Pin the commit, model name or snapshot, configuration, and evaluation date. Use only the fictional case data. Request authorization before a test that may cost money.
2. Run the cases independently. Create a fresh UUID per case, combine it with that case’s pages, and use the repository prompt and version 1 schema. Save the exact response and any failure code with the case ID. For direct mode, send only the case’s source and explicit consent through the guarded endpoint.
3. Apply the actual application import checks. Record contract failures and citation failures separately. A rejected response has no usable proposals. Record the incorrect page or quote for each evidence failure.
4. Compare each proposal’s canonical configuration and source page against the expected rules. Apply the normal rule parser to values, using exact byte conversion for size limits. Treat a required extension and a minimum count of one for that extension as equivalent, and count each expected rule at most once. Mark unsupported, duplicate, incorrect, or ungrounded proposals as incorrect. A missing supported rule is a miss even when an unresolved item mentions it.
5. Review unresolved items separately. Compare the cited instruction and reason rather than requiring identical explanation wording. Count incorrect or invented unresolved items separately from rule metrics.
6. Record correct, incorrect, missed, evidence failure, and unresolved counts for each case before totaling them. Report micro precision as correct divided by correct plus incorrect, and micro recall as correct divided by correct plus missed. Report an undefined quotient as unavailable. Keep request failures visible in the results and report any repeated runs separately.

## Results

No live model evaluation was performed. The fixture contains expected answers for future measurement. Model accuracy, precision, and recall are unmeasured. Automated tests use scripted responses and fictional credentials. They exercise the contract and evidence checks, provider transport and error mapping, authenticated access boundaries, and manual review. They measure application behavior.
