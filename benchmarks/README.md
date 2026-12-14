# PatchProof benchmarks

Start with the [offline Vitest benchmark](local/README.md) for a controlled comparison of CLI versions.

## Historical cases

The historical benchmark uses immutable bug-fix commits from public repositories. Inspection clones and reads upstream sources. Check mode also **installs dependencies and executes upstream code**. Use a disposable runner without credentials. Upstream maintainers do not endorse these measurements.

```console
node scripts/run-benchmark.mjs --mode inspect --output-dir artifacts/benchmark
node scripts/run-benchmark.mjs --case requests-file-wrapper --mode check
node scripts/render-benchmarks.mjs
```

Pass `--output-dir` to keep local experiments separate from the archive. Without it, the runner writes to `benchmarks/results/`, the input to `render-benchmarks.mjs`. A historical duration includes cloning and checkout. A recognized report may still be inconclusive. Check results include a separate `matchesExpectation` field.

The [June 2026 archive](check-results.json) recorded ten inconclusive aggregate results. Two cases produced a targeted `proven` result under the earlier rules. The Zod command ran a whole file containing four selected tests, so those runs do not establish four independent proofs. The archived results remain unchanged.
