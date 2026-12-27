# PatchProof benchmarks

[Compare all 59 fixes](../docs/benchmarks/comparison.md) · [Submit one case](community/README.md) · [30 community replays](../docs/benchmarks/community.md) · [Earlier results](RESULTS.md)

Start with the [offline Vitest benchmark](local/README.md) for a controlled comparison of CLI versions.

## Historical cases

The historical benchmark uses immutable bug-fix commits from public repositories. Inspection clones and reads upstream sources. Check mode also **installs dependencies and executes upstream code**. Use a disposable runner without credentials. Upstream maintainers do not endorse these measurements.

```console
node scripts/run-benchmark.mjs --mode inspect --output-dir artifacts/benchmark
node scripts/run-benchmark.mjs --case werkzeug-float-notation --mode check --output-dir artifacts/benchmark
```

Local runs default to `artifacts/benchmark/`. Override that path with `--output-dir`. A historical duration includes cloning and checkout. A recognized report may still be inconclusive. Check results include a separate `matchesExpectation` field.

The [June 2026 archive](check-results.json) recorded ten inconclusive aggregate results. Two cases produced a targeted `proven` result under the earlier rules. The Zod command ran a whole file containing four selected tests, so those runs do not establish four independent proofs. The archived results remain unchanged.

## December replay

[Results](RESULTS.md) · [Compact evidence](replay.json) · [Runner logs](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51679101527)

We selected non-merge fixes that changed implementation and tests in two Python libraries. This convenience sample overrepresents Python. It measures neither general accuracy nor the prevalence of bugs. The expected status in the manifest is a hypothesis. File fallback proves only that the changed file distinguishes the revisions. A runtime exception can leave the result inconclusive even if head passes.

The recorded run used commit `57cdb9939c74c8e53e66e895969983477c8a9b86`, Ubuntu, Node 24, Python 3.12 and pytest 8.4.2. Upstream dependencies and runner images can drift. Build with `corepack pnpm install --frozen-lockfile` and `corepack pnpm build` before the single-case command above. To repeat all 19, dispatch Historical benchmarks with cohort `pytest-replay` and mode `check`. Workflow success records completion, regardless of proof status.

Download the run with `gh run download RUN_ID -D artifacts/replay`. On a review branch, run `node scripts/archive-replay.mjs artifacts/replay RUN_ID` and `node scripts/render-benchmarks.mjs`. Review diagnostics for sensitive text and update the narrative, version and counts before publishing. The compact archive retains the first pytest error line and outcomes instead of full process logs.
