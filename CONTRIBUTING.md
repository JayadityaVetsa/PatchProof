# Contributing to PatchProof

PatchProof welcomes first-time open-source contributors.

## Before contributing

1. Read [VISION.md](VISION.md), [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md), and [ARCHITECTURE.md](ARCHITECTURE.md).
2. Search existing issues and pull requests.
3. For behavior changes, open an issue describing the user problem and evidence.
4. For architecture changes, propose or update an ADR in `docs/decisions/`.

## Contribution standards

- Preserve canonical status meanings.
- Never convert uncertainty into `proven`.
- Add tests for every behavior change.
- Keep the deterministic core independent from AI services.
- Avoid hidden network calls and telemetry.
- Keep changes focused and explain tradeoffs.
- Update user-facing documentation in the same pull request.

## Pull requests

A good pull request includes:

- Problem and intended outcome.
- Reproduction or fixture.
- Design notes for non-trivial changes.
- Tests and their observed result.
- Security implications.
- Documentation and changelog impact.

Maintainers may ask contributors to split unrelated changes.

## Code review expectations

Reviews evaluate correctness, evidence, security, compatibility, clarity, and maintainability. Reviews address the work, not the contributor. AI-assisted contributions are welcome when the contributor understands, tests, and takes responsibility for the result.

## Development workflow

Use Git, Node.js 22.13+ or 24, and Corepack. The workspace pins pnpm 10.12.1. From the repository root run the following commands.

```console
corepack pnpm install --frozen-lockfile
corepack pnpm test
corepack pnpm demo
corepack pnpm check
```

Vitest resolves workspace packages to source so a fresh checkout needs no preliminary build. Run `corepack pnpm exec vitest run packages/core/test/evidence.test.ts` for a fast edit loop. Open `artifacts/patchproof-demo.html` to inspect the viewer. For CLI work, run `corepack pnpm build` and `node packages/cli/dist/cli.cjs --help`. Rebuild the tracked Action with `corepack pnpm bundle:action` after source changes and include the regenerated bundle in your PR.

Use `corepack pnpm test:coverage` to check thresholds, `corepack pnpm benchmark:local --runs 1` for an offline real Vitest smoke test, and `corepack pnpm acceptance:package` for a local installation and Action check. See [the benchmark protocol](benchmarks/local/README.md).

The test suite creates temporary Git repositories and worktrees. Python adapter execution tests additionally require a supported Python interpreter.

## Conduct and security

Follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately according to [SECURITY.md](SECURITY.md), not through public issues.
