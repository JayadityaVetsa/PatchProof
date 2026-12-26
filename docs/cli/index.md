# CLI reference

## `patchproof inspect`

Shows revisions, adapter, selected tests, support files, commands, source spans, and reasons without executing repository code.

```sh
patchproof inspect --base origin/main --head HEAD
patchproof inspect --base origin/main --format json --output inspection.json
```

## `patchproof check`

Creates isolated worktrees, installs dependencies, evaluates targeted tests against base and head, compares clean suites, writes reports, and cleans up.

```sh
patchproof check --base origin/main --head HEAD
patchproof check --base origin/main --yes --format json --output report.json
```

Important options:

- `--base <ref>` and `--head <ref>`.
- `--adapter javascript|python`.
- `--project-root <path>`.
- `--config <path>`.
- `--format text|markdown|json`.
- `--output <path>`.
- `--allow-dirty`.
- `--keep-worktrees`.
- `--quiet` and `--debug`.
- `--yes` to acknowledge host execution non-interactively.

Run `patchproof --help` and `patchproof check --help` for the version-matched interface.

## Select tests explicitly

When a shared helper changes, the tests that use it may have no changed lines. From v0.1.3, repeat `--test` on `inspect` or `check` to **replace** automatic selection for this comparison. Start with a preview.

```sh
patchproof inspect --base origin/main --test "tests/**/test_*.py"
patchproof check --base origin/main --test tests/test_orders.py::test_total
patchproof inspect --test "src/cart.test.ts::cart > tax" --test src/fees.test.ts
```

- Use forward slashes relative to the detected or configured project root. Quote globs so PatchProof expands them against regular files committed on head. Use `*`, `?` or `**`. Existing test include and exclude rules still apply.
- A file selects its cases, including unchanged ones. Overlapping selectors run once. For one case, copy its exact ID from the file preview. A case ID requires a literal file path. Missing or ambiguous targets and case selections that require a whole-file fallback stop planning before setup.
- Only the targeted replay narrows. Both clean suites still run. Keep the default check as well if other changed tests need verification. Expected-failure rules must refer to selected tests.
- PatchProof does not infer which tests import a helper. If the **new** helper is test infrastructure needed on base, include its path in `tests.support`. This copies it to base after the clean suites. If the helper itself is what you want to compare, keep it out of support so each revision uses its own version.

## Offline reports

Run `patchproof demo --output example.html` outside your Git checkout to explore sample results. On a clean feature branch, use the following commands to view real evidence.

```sh
patchproof check --head HEAD --format json --output proof.json
patchproof report proof.json --output proof.html
```

`demo` uses sample evidence. `report` reads a schema v1 check result, validates the shape and renders it without running repository code. Both commands require a new output path or `--output -` for standard output. See [demo walkthrough](../DEMO.md).

## Exit codes

| Exit | Meaning                                                   |
| ---: | --------------------------------------------------------- |
|    0 | Successful inspection, export or proven aggregate         |
|    1 | `not_proven`, `still_failing`, `no_tests` or `regression` |
|    2 | Usage, configuration, planning or invalid report input    |
|    3 | Inconclusive evidence or execution error                  |
|    4 | Execution declined or check interrupted                   |
|    5 | Unexpected internal CLI failure                           |

A setup or execution error may leave no JSON report. Inspect the diagnostic on standard error.
