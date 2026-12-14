# Benchmarks

## Local correctness checks

From a built checkout, run `node scripts/benchmark-local.mjs --runs 1`. Nine Git fixtures exercise the bundled CLI and real Vitest. They cover overlapping test names, punctuation, runtime errors, skipped tests and a passing target alongside a failing suite. Each sample checks individual verdicts, suite health, the aggregate and the process exit code. The local run needs no network after dependency installation.

See the [fixture definitions and measurement protocol](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/local/README.md). Read the raw results at `artifacts/local-benchmark.json`.

## Historical cases

The historical benchmark evaluates pinned bug-fix commits. Inspection clones repositories and reads sources. Check mode also installs dependencies and runs upstream code. Use a disposable runner without credentials. The projects do not endorse the results.

Each historical record includes the following fields.

- Repository and immutable base/head SHAs.
- Adapter and explicit commands.
- Selection reasons and granularity.
- Expected and actual canonical status.
- Duration, fallbacks, unsupported cases, and false-negative causes.

Results are generated from [`benchmarks/manifest.json`](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/manifest.json). Unsupported and inconclusive cases remain visible rather than being excluded.

### First full run

The first full run evaluated ten repositories on June 20, 2026.

- Two repositories produced a targeted `proven` result under the earlier rules. The Zod command targeted a file containing four selected tests, so the archive cannot establish four independent proofs.
- Two repositories produced `not_proven` targeted evidence.
- Six repositories produced `inconclusive` targeted evidence.
- One case exposed a pre-execution nested-project transplant bug, which was fixed and rerun.
- All ten aggregate results remained `inconclusive` because the historical clean suites did not run reliably in the minimal modern environment.

See the [archived check results](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/check-results.json) and the [workflow run](https://github.com/JayadityaVetsa/PatchProof/actions/runs/27885630451). The inspection table below records selection only.

<!-- benchmark-summary:start -->

| Case                          | Mode    | Status   | Tests |
| ----------------------------- | ------- | -------- | ----: |
| axios-http-adapter-error      | inspect | selected |     1 |
| click-fish-completion         | inspect | selected |     1 |
| date-fns-chinese-month        | inspect | selected |     2 |
| httpx-request-timeout         | inspect | selected |     1 |
| pydantic-generator-max-length | inspect | selected |     1 |
| pytest-initial-conftest       | inspect | selected |     1 |
| requests-file-wrapper         | inspect | selected |     1 |
| vite-null-export-glob         | inspect | selected |     1 |
| vitest-inline-diff-config     | inspect | selected |     1 |
| zod-default-map-set-clone     | inspect | selected |     4 |

<!-- benchmark-summary:end -->

## Local results

On Windows with Node 22.14.0 and Vitest 4.1.10, the baseline at `1dcb835` matched five of nine fixtures and returned three false proofs. The new implementation matched all nine with zero false proofs. This is a correctness check on a controlled set. It does not estimate a false-positive rate in other projects.
