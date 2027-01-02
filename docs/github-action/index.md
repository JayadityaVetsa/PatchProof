# GitHub Action

From a Git checkout, run `npx @jayadityavetsa/patchproof init`. Review and commit `.github/workflows/patchproof.yml`. Existing files are preserved. Until the first release that includes `--dry-run`, you can preview the proposed workflow YAML on standard output without creating directories or files from a current built source checkout (`node <patchproof-checkout>/packages/cli/dist/cli.cjs init --dry-run`). The workflow runs on pull requests and fails on regressions, still-failing tests or execution errors. To require proof, set `fail-on: non-proven`. Use ephemeral runners without secrets because setup and tests execute contributor code.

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
      - uses: JayadityaVetsa/PatchProof@e024f985f8c184624bd3b2ec9ebcf3ed7536c4fd # 0.1.7
        with:
          fail-on: regression,still_failing
```

The Action reads trusted base/head SHAs from the `pull_request` payload, writes a Markdown summary, emits status/count outputs, and optionally uploads redacted JSON.

Action revisions built after `0.1.7` that include this change also emit `selected-count` for `report.tests.length`; the `0.1.7` revision pinned in the examples above does not expose `selected-count`. Outputs such as `selected-count` are emitted only once a report exists; if the Action fails earlier during input validation or setup, `status` is set to `error` and `selected-count` is omitted so setup failures are not reported as `0`.

## Enforce proof on release branches

To keep feedback on every pull request but require proof only when it targets a `release/*` branch, select the failure policy using `github.base_ref` (the target branch, not the source branch).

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
      - uses: JayadityaVetsa/PatchProof@e024f985f8c184624bd3b2ec9ebcf3ed7536c4fd # 0.1.7
        with:
          fail-on: ${{ startsWith(github.base_ref, 'release/') && 'non-proven' || 'regression,still_failing,error' }}
```

- PRs targeting `release/1.0`, for example, use `non-proven`: only a `proven` aggregate passes.
- PRs targeting `main` or `develop` use `regression,still_failing,error`: `not_proven`, `inconclusive` and `no_tests` remain visible without failing the check.

Both policies fail on `regression`, `still_failing` and `error`. Exceptions during Action execution (including invalid inputs and failed artifact uploads) also fail the check regardless of the selected policy. The `startsWith` comparison is case-insensitive; a branch named just `release` does not match `release/`.

Make the PatchProof check required in your branch protection rules or rulesets if it should block merging. Do not filter `on.pull_request.branches` to release branches if you also want feedback on other PRs.

## Upgrading to 0.1.7

Update the PatchProof step to the commit shown above. The installer leaves existing workflows untouched. Version 0.1.7 improves [printing filtered HTML reports](/cli/#offline-reports).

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

An Action revision built from v0.1.3 or newer accepts a multiline `tests` input. The example above uses automatic discovery by default. To check a shared helper with this revision, add the following under `with`:

```yaml
tests: |
  tests/test_orders.py::test_total
  tests/shipping/**/test_*.py
```

This replaces automatic selection for that step. Keep a separate default step if needed. See [explicit selection](../cli/index.md#select-tests-explicitly).
