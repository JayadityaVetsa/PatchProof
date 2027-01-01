# PatchProof

**Would your AI-generated regression test have caught the original bug?**

PatchProof runs the changed pytest, Jest or Vitest test against the code before and after a fix. Review the failing assertion, the passing result and both clean suites. Works locally and in GitHub Actions without a model, account or telemetry.

[![npm](https://img.shields.io/npm/v/%40jayadityavetsa%2Fpatchproof)](https://www.npmjs.com/package/@jayadityavetsa/patchproof) [![CI](https://github.com/JayadityaVetsa/PatchProof/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JayadityaVetsa/PatchProof/actions/workflows/ci.yml)

[Interactive demo](https://jayadityavetsa.github.io/PatchProof/patchproof-demo.html) · [Install](#quickstart) · [Docs](https://jayadityavetsa.github.io/PatchProof/) · [Benchmarks](benchmarks/RESULTS.md) · [Contribute](CONTRIBUTING.md)

**[Try PatchProof on one real fix](https://jayadityavetsa.github.io/PatchProof/pilot/)** · We’re looking for five developers to try a change and tell us whether the result helped. Free and local. No signup or report upload.

## Quickstart

| Goal                    | First step                                                                                                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Try it in your browser  | [Explore a sample report](https://jayadityavetsa.github.io/PatchProof/patchproof-demo.html)                                                                                                           |
| Review a committed fix  | `npx @jayadityavetsa/patchproof inspect --head HEAD`                                                                                                                                                  |
| Add a PR check          | `npx @jayadityavetsa/patchproof init`                                                                                                                                                                 |
| Help improve PatchProof | [Pick a first issue](https://github.com/JayadityaVetsa/PatchProof/labels/good%20first%20issue) or [suggest a bug fix](https://github.com/JayadityaVetsa/PatchProof/issues/new?template=benchmark.yml) |

To run the packaged CLI, use Git and Node.js 22 or 24. Python projects also need Python 3.10–3.14 with pip and venv. For source builds, see the [workspace requirements](CONTRIBUTING.md#development-workflow).

Start on a **clean branch** with a committed fix and a local main or origin/main. Review the commands printed by inspect, then run:

```sh
npx @jayadityavetsa/patchproof check --head HEAD
```

Changed only a shared helper? Select the tests that use it, even if their files are unchanged. Repeat `--test` to combine paths, quoted globs or exact case IDs. Explicit selection replaces automatic discovery. Both clean suites still run.

```sh
npx @jayadityavetsa/patchproof inspect --base origin/main --test "tests/**/test_*.py"
npx @jayadityavetsa/patchproof check --base origin/main --test tests/test_orders.py::test_total
```

**Setup and tests run with your permissions.** Use disposable runners without secrets for unfamiliar code. Reports can contain private output. [Security model](SECURITY.md)

The installer creates `.github/workflows/patchproof.yml` without overwriting existing files. Review and commit it. It fails on regressions, still-failing tests and execution errors. [Configure stricter checks](docs/github-action/index.md) · [Review with your agent](docs/ai-agents/review.md) · [Install the CLI](docs/getting-started/index.md)

## A real bug caught in IceCream

For `0.9999996` seconds the old timer displayed `1000.00ms`. The new test expected `1.00s`. Both clean suites passed. The changed assertion failed on the parent and passed after the fix.

[Read the replay](docs/benchmarks/timer.md) · [30 new repositories](docs/benchmarks/community.md) · [29 earlier fixes](benchmarks/RESULTS.md)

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

## How to read a result

[Replay the pycountry case study](docs/benchmarks/pycountry.md). See why two misspelled country names prove a fix and a passing guard test changes the combined verdict.

| Result          | What to check next                                                   |
| --------------- | -------------------------------------------------------------------- |
| `proven`        | Does the base assertion or expected exception match the bug?         |
| `not_proven`    | Look for a pass on both revisions or a mismatched expected failure.  |
| `still_failing` | Compare assertion failures on both sides.                            |
| `inconclusive`  | Check skipped cases, imports, selection, timeouts and runner output. |
| `no_tests`      | Review the diff and configured include patterns.                     |
| `regression`    | Investigate the newly failing suite even if a target was proven.     |

Built-in runners verify execution before awarding proof. File-level results cover a whole file. Custom commands are trusted and can weaken attribution. A proof covers only the named targets and revisions. [Evidence rules](docs/selection/index.md) · [CLI reference](docs/cli/index.md)

If a pytest regression raises an exception before reaching the assertion, [configure its expected type and message](docs/configuration/index.md#expected-pytest-exceptions) for each failing case. Unconfigured exceptions remain inconclusive.

## Contribute

[Start here](CONTRIBUTING.md) for a small documentation change, a test fixture or a [one-file benchmark submission](benchmarks/community/README.md). For implementation work, see [architecture](ARCHITECTURE.md) and [testing](TESTING.md).

[Apache 2.0](LICENSE) · [Contributing](CONTRIBUTING.md) · [Report an issue](SUPPORT.md)
