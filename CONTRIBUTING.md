# Contributing to PatchProof

PatchProof welcomes first-time open-source contributors.

## Your first contribution

| Time available  | Start here                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A few minutes   | [Suggest a public bug fix](https://github.com/JayadityaVetsa/PatchProof/issues/new?template=benchmark.yml) with a commit and a test name. No installation required. |
| A short session | [Pick a first issue](https://github.com/JayadityaVetsa/PatchProof/labels/good%20first%20issue) or [submit one benchmark file](benchmarks/community/README.md).      |
| A deeper change | [Browse help wanted](https://github.com/JayadityaVetsa/PatchProof/labels/help%20wanted) and read the relevant [architecture section](ARCHITECTURE.md).              |

1. Check the issue for existing work. Comment with your plan or open a focused issue for a new behavior.
2. Fork the repository, clone your fork and create a branch with `git switch -c my-change`.
3. Install dependencies as shown below. Follow the issue's verification steps. For docs, run `corepack pnpm check:docs`. For benchmark data, run `node scripts/community-cases.mjs validate`.
4. Open a PR against main with the issue number, what changed and what you verified. Screenshots and logs should use public or synthetic data.

Discuss architecture changes before implementation. Design decisions live in `docs/decisions/`.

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

Reviews evaluate correctness, evidence, security, compatibility, clarity, and maintainability. Reviews address the work, not the contributor.

## AI-assisted contributions

AI assistance is welcome for code, tests, and documentation. A human contributor must review the full diff, understand what changed and why, verify the result, and take responsibility for the PR. Describe any material AI assistance and the checks you personally verified in the PR. Be ready to explain the change and respond to review feedback.

## Development workflow

Use Git, Corepack, and a Node.js version that satisfies the [workspace manifest](package.json) (`^22.18.0 || ^24.11.0 || >=26.0.0`). CI tests Node.js 22 and 24. For the packaged CLI, see [Node.js compatibility](docs/compatibility/index.md).

The workspace pins pnpm 10.12.1. From the repository root run the following commands.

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
