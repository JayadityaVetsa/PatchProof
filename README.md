# PatchProof

**Would this regression test have caught the bug?** PatchProof runs a changed test against two real Git commits. It shows what failed before the fix, what passed after it, and whether the full suite got worse.

[Try the demo](docs/DEMO.md) · [Install](#quickstart) · [Read the evidence](#how-to-read-a-result) · [Benchmark cases](benchmarks/local/README.md) · [Contribute](CONTRIBUTING.md)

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

## Quickstart

Use Git and a current Node.js 22 (22.13+) or 24 installation. The CLI supports Jest, Vitest and pytest. Python projects need Python 3.10–3.14 with `venv` and pip.

**Try this checkout locally.** The HTML commands in this branch have not been published. From the PatchProof repository root, run the following commands.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm demo
```

Open `artifacts/patchproof-demo.html` in a browser. It contains sample data and works offline. To install this exact CLI build, run the following commands.

```sh
corepack pnpm build
corepack pnpm pack:cli
npm install --global ./artifacts/jayadityavetsa-patchproof-0.1.0-alpha.3.tgz
patchproof --version
```

The [published alpha](https://www.npmjs.com/package/@jayadityavetsa/patchproof) is also available via `npm install --global @jayadityavetsa/patchproof@alpha`. Check `patchproof --help` for commands included in your installed version.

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

Use a `pull_request` workflow with `contents: read` and full checkout history. The Action compares the PR head with its unique merge base, writes a job summary and exposes `report-path`. Pin the Action to a reviewed commit. The [workflow example](.github/workflows/example-patchproof.yml) uses this repository's local Action. See [instructions for another repository](docs/github-action/index.md).

## Verify the project

```sh
corepack pnpm check
corepack pnpm test:coverage
corepack pnpm benchmark:local --runs 1
corepack pnpm acceptance:package
```

The [controlled benchmark](benchmarks/local/README.md) runs nine two-commit Git fixtures with real Vitest. The [historical archive](benchmarks/RESULTS.md) documents a separate experiment on upstream repositories, including inconclusive results.

[Apache 2.0](LICENSE) · [Contributing](CONTRIBUTING.md) · [Report an issue](SUPPORT.md)
