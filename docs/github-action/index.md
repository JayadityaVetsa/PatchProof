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
      - uses: JayadityaVetsa/PatchProof@147c224bea30835d8c57493e4f5bff906f3e77a4 # 0.1.2
        with:
          fail-on: regression,still_failing
```

The Action reads trusted base/head SHAs from the `pull_request` payload, writes a Markdown summary, emits status/count outputs, and optionally uploads redacted JSON.

## Upgrading from 0.1.1

Update the PatchProof step to the commit shown above. The installer leaves existing workflows untouched. Version 0.1.2 isolates nested pytest projects and adds hints for inconclusive tests and suites.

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

## Select unchanged tests

An Action revision built from v0.1.3 or newer accepts a multiline `tests` input. The older pinned example above uses automatic discovery. To check a shared helper with a newer revision, add the following under `with`:

```yaml
tests: |
  tests/test_orders.py::test_total
  tests/shipping/**/test_*.py
```

This replaces automatic selection for that step. Keep a separate default step if needed. See [explicit selection](../cli/index.md#select-tests-explicitly).
