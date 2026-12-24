# PatchProof

**Would this regression test have caught the bug?** PatchProof runs a changed test against two real Git commits. It shows what failed before the fix, what passed after it, and whether the full suite got worse.

[![npm](https://img.shields.io/npm/v/%40jayadityavetsa%2Fpatchproof)](https://www.npmjs.com/package/@jayadityavetsa/patchproof) [![CI](https://github.com/JayadityaVetsa/PatchProof/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JayadityaVetsa/PatchProof/actions/workflows/ci.yml)

[Interactive demo](https://jayadityavetsa.github.io/PatchProof/patchproof-demo.html) · [Install](#quickstart) · [Docs](https://jayadityavetsa.github.io/PatchProof/) · [Benchmarks](benchmarks/RESULTS.md) · [Contribute](CONTRIBUTING.md)

## One fix, two passing tests

Suppose a checkout bug lets a discount push a balance below zero. The fix is `Math.max(0, subtotal - discount)`. Both new tests pass in CI.

```ts
test("caps discounts", () => expect(balance(10, 15)).toBe(0));
test("preserves a positive balance", () => expect(balance(10, 4)).toBe(6));
```

| Changed test                 | Before the fix     | After the fix | Verdict      |
| ---------------------------- | ------------------ | ------------- | ------------ |
| caps discounts               | Expected 0, got −5 | Passed        | `proven`     |
| preserves a positive balance | Passed             | Passed        | `not_proven` |

The second test still protects useful behavior. Only the first demonstrates the bug. In the [sample report](docs/DEMO.md), choose **Not proven** to see the difference, then expand **Full suite** to investigate a separate shipping failure.

![Offline report with test filters, selection details and paired runner evidence](docs/public/report-preview.png)

## Real bugs caught

| Upstream fix                                                                                                                | Before the fix                                                             | After the fix                                         | Scope           |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------- | --------------- |
| [Werkzeug URL formatting](https://github.com/pallets/werkzeug/commit/f88164a271dd3e86a3241389ddc5c53eca4b9e4a)              | Building a URL for 0.00001 returned `/1e-05`                               | The assertion rejecting scientific notation passed    | Individual test |
| [more-itertools seekable](https://github.com/more-itertools/more-itertools/commit/6b1907de293a655fb77881bf81948f95fd15bd7c) | Peeking with a zero-length cache lost the first item, returning `[20, 30]` | The test file passed with the expected `[10, 20, 30]` | Whole file      |

Both clean suites passed on both revisions. Of 19 fixes replayed in December, 10 were proven (4 at case level and 6 at file level), 8 were inconclusive and 1 was mixed. The mixed fix had one proven test and one that already passed, yielding `not_proven` overall. The additional 10 June runs were all inconclusive overall.

[All 29 fixes](benchmarks/RESULTS.md) · [Recorded assertions and suite outcomes](benchmarks/replay.json)

## Quickstart

Use Git and a current Node.js 22 (22.13+) or 24 installation. The CLI supports Jest, Vitest and pytest. Python projects need Python 3.10–3.14 with `venv` and pip.

Install the CLI from npm.

```sh
npm install --global @jayadityavetsa/patchproof
patchproof --version
```

Open the [interactive demo](https://jayadityavetsa.github.io/PatchProof/patchproof-demo.html) to explore sample evidence in your browser, or generate the same report offline from any directory.

```sh
patchproof demo --output example.html
```

**Check a trusted project.** Start on a clean feature branch with a committed fix and changed tests. With a local `main` or `origin/main`, the default comparison uses the common ancestor.

```sh
patchproof inspect --head HEAD
patchproof check --head HEAD --format json --output proof.json
patchproof report proof.json --output proof.html
```

`inspect` reads Git objects and prints both command plans. Review those commands and the listed support files before approving `check`. To pin a comparison, add `--base <ancestor-sha> --head <commit-sha>`. A nonzero check can still produce useful JSON. Run `report` separately if your shell stops on errors. Keep output files outside the repository or ignore them before the next check.

> **Host execution** · Worktrees isolate Git state. Setup and test commands retain your account's permissions. Use disposable runners without credentials for untrusted code. Inspect reports before sharing because logs can include private data. [Security model](SECURITY.md)

## How it works

```mermaid
flowchart LR
  Input[CLI or Action] --> Plan[Resolve commits and select changed tests]
  Plan --> Base[Base worktree]
  Plan --> Head[Head worktree]
  Base --> B[Run base suite]
  Head --> H[Run head suite]
  B --> Copy[Copy selected tests and support from head]
  Copy --> BT[Run target on base]
  H --> HT[Run target on head]
  BT --> Proof[Compare target evidence]
  HT --> Proof
  B --> Suites[Compare suite outcomes]
  H --> Suites
  Proof --> Result[Aggregate and report]
  Suites --> Result
```

Discovery reads the requested head commit, including when the active checkout differs. The configuration file still comes from the invoking checkout. Projects can choose one nested root per invocation. See [architecture](ARCHITECTURE.md) and [configuration](docs/configuration/index.md).

## How to read a result

| Result          | What to check next                                                   |
| --------------- | -------------------------------------------------------------------- |
| `proven`        | Review the base assertion. Does it describe the intended bug?        |
| `not_proven`    | Look for a pass on both revisions or a mismatched expected failure.  |
| `still_failing` | Compare assertion failures on both sides.                            |
| `inconclusive`  | Check skipped cases, imports, selection, timeouts and runner output. |
| `no_tests`      | Review the diff and configured include patterns.                     |
| `regression`    | Investigate the newly failing suite even if a target was proven.     |

Built-in runners verify execution before awarding proof. File-level results cover a whole file. Custom commands are trusted and can weaken attribution. A proof covers only the named targets and revisions. [Evidence rules](docs/selection/index.md) · [CLI reference](docs/cli/index.md)

## GitHub Actions

From a Git checkout, run `npx @jayadityavetsa/patchproof init`. Review and commit `.github/workflows/patchproof.yml`. Existing files are preserved. The workflow runs on pull requests and fails on regressions, still-failing tests or execution errors. To require proof, set `fail-on: non-proven`. Use ephemeral runners without secrets because setup and tests execute contributor code. [Action guide](docs/github-action/index.md)

## Verify the project

```sh
corepack pnpm check
corepack pnpm test:coverage
corepack pnpm benchmark:local --runs 1
corepack pnpm acceptance:package
```

The [controlled benchmark](benchmarks/local/README.md) runs nine two-commit Git fixtures with real Vitest. The [historical archive](benchmarks/RESULTS.md) documents a separate experiment on upstream repositories, including inconclusive results.

[Apache 2.0](LICENSE) · [Contributing](CONTRIBUTING.md) · [Report an issue](SUPPORT.md)
