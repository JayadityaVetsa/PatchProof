# GitHub Action

From a Git checkout, run `npx @jayadityavetsa/patchproof init`. Review and commit `.github/workflows/patchproof.yml`. Existing files are preserved. The workflow runs on pull requests and fails on regressions, still-failing tests or execution errors. To require proof, set `fail-on: non-proven`. Use ephemeral runners without secrets because setup and tests execute contributor code.

## Copy the workflow manually

```yaml
name: PatchProof
on: pull_request
permissions:
  contents: read

jobs:
  patchproof:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: JayadityaVetsa/PatchProof@44ed44a6ffc439d3f316e61a8dd87b814395ff0d # 0.1.1
        with:
          fail-on: regression,still_failing
```

The Action reads trusted base/head SHAs from the `pull_request` payload, writes a Markdown summary, emits status/count outputs, and optionally uploads redacted JSON.

## Try the upcoming pytest diagnostics

The stable installer pins the released Action. To try isolated pytest temporary projects and more detailed inconclusive results, replace the PatchProof step's `uses` line with `uses: JayadityaVetsa/PatchProof@be0789b015a9e2995240876602d03d8a907f240c`. This [development snapshot](https://github.com/JayadityaVetsa/PatchProof/commit/be0789b015a9e2995240876602d03d8a907f240c) contains changes beyond npm 0.1.1. Keep the remaining workflow settings unchanged.

## Fork safety

- Use `pull_request`, never `pull_request_target`, to execute contributor code.
- Keep permissions read-only.
- Do not expose secrets.
- Prefer GitHub-hosted ephemeral runners.
- Pin third-party Actions and PatchProof itself to full commit SHAs.

PatchProof worktrees isolate Git state, not operating-system privileges.

## When the base branch moves

By default, the Action finds the unique common ancestor of the pull request base and head. This keeps later commits on the base branch out of the comparison. Explicit `base` inputs must be ancestors of head. Fetch full history and pin both inputs if Git cannot choose a unique ancestor.

The Action rejects `pull_request_target` and validates adapter and failure-policy inputs before execution. The `report-path` output points to a unique temporary JSON file on the runner. Download an uploaded artifact to use the offline viewer.
