# Ten checks with real Git and Vitest

This benchmark asks whether PatchProof correctly distinguishes a regression test from a weak test, a runtime failure or a skipped test. Each scenario creates a two-commit repository. The implementation starts by returning the price unchanged. The default fix clamps negative prices to zero.

## Run locally

From the repository root, install the locked dependencies and build the CLI once.

```console
corepack pnpm install --frozen-lockfile
corepack pnpm build
node scripts/benchmark-local.mjs --runs 1
```

The benchmark runs offline after installation. It writes `artifacts/local-benchmark.json` and exits nonzero if a verdict differs from the table below. Omit `--runs` for three samples per scenario. Use `--output` to keep previous results.

To compare an older version, build that revision in a separate checkout and point the same harness at the bundled CLI. The included baseline was built from `1dcb835`.

```console
node scripts/benchmark-local.mjs --cli ../baseline/packages/cli/dist/cli.cjs --runs 1 --observe --output artifacts/before.json
node scripts/benchmark-local.mjs --runs 1 --output artifacts/after.json
```

`--observe` records mismatches without failing the run. Invalid reports, unexpected revisions, modified source checkouts or incomplete worktree cleanup still stop the benchmark. The run uses a private temporary directory and removes it on completion.

## Expected outcomes

| Scenario         | Changed test                                                  | Suite      | Aggregate    |
| ---------------- | ------------------------------------------------------------- | ---------- | ------------ |
| proof            | A negative price fails on base and passes on head             | healthy    | proven       |
| weak             | A positive price already passed on base                       | healthy    | not_proven   |
| mixed            | `refund` already passed but `refund edge` needed the fix      | healthy    | not_proven   |
| nested-literal   | A nested test with regex punctuation needs the fix            | healthy    | proven       |
| unicode-neighbor | Only one near-identical combining-accent test changed         | improved   | not_proven   |
| runtime-error    | A TypeError prevents the assertion on base                    | healthy    | inconclusive |
| skipped-on-head  | The test fails on base and skips on head                      | healthy    | inconclusive |
| still-failing    | Clamping to −1 still fails the new test                       | regression | regression   |
| suite-regression | Returning zero passes the new test and breaks an existing one | regression | regression   |
| no-tests         | Only the implementation changes                               | healthy    | no_tests     |

Each sample must match every case ID, case granularity, verdict, suite status, aggregate and CLI exit code. A false proof means a test was reported as `proven` when that result was not expected. An inconclusive report can be correct, as the runtime and skip controls show.

## What the clock measures

The timer starts just before launching the bundled CLI and stops when it exits. It includes Git operations, setup, suite runs, targeted test processes, reporting and worktree cleanup. It excludes fixture creation, post-run validation, dependency installation and compilation. Setup adds a local executable for the workspace's locked Vitest. PatchProof supplies its normal runner arguments and name filters.

The JSON records each sample, the expected verdicts, per-scenario medians, tool versions, revision IDs and SHA-256 fingerprints of the CLI and harness. The overall median pools all samples. These small synthetic fixtures measure correctness and local process overhead. They cannot predict throughput on a large suite, validate pytest or Jest, or estimate a population-wide false-positive rate. A single run is a smoke measurement. Repeat samples on an idle machine for latency comparisons.

## Measured comparison

Windows x64, Node 22.14.0, Git 2.44.0.windows.1 and Vitest 4.1.10. One run per fixture on each build with the same harness and Git histories.

| Result                               | [Baseline 1dcb835](before.json) | [Revised CLI](after.json) |
| ------------------------------------ | ------------------------------: | ------------------------: |
| Scenarios matching every expectation |                             5/9 |                       9/9 |
| Incorrectly proven targets           |                               3 |                         0 |
| Median wall time across nine checks  |                        23.323 s |                  20.188 s |

The original selector for `refund` also ran `refund edge`. The shared failure credited the wrong test. A runtime exception on base and a skipped case on head also produced false proofs. The nested title with punctuation missed a valid proof. The revised build matched all four controls. These timings are descriptive single samples under varying local load. They do not establish a speedup.
