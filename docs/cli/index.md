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

## Offline reports

Run `patchproof demo --output example.html` outside your Git checkout to explore sample results. On a clean feature branch, use the following commands to view real evidence.

```sh
patchproof check --head HEAD --format json --output proof.json
patchproof report proof.json --output proof.html
```

`demo` uses sample evidence. `report` reads a schema v1 check result, validates the shape and renders it without running repository code. Both commands require a new output path or `--output -` for standard output. They are available in this source build. See [demo walkthrough](../DEMO.md).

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
