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

Printing the HTML report includes every test that matches the current status filter and search, even when a different test is selected on screen. The printed count and test IDs identify the included targets. The overall verdict and full-suite summary still describe the entire run. If nothing matches, the printout shows the empty result. Use **Reset** to include all tests.

Expand **Runner output** or **Why this target?** before printing to include that evidence. Collapsed sections print only their headings. Filtering changes the printout, but the saved HTML still contains the full report.

Run `patchproof demo --output example.html` outside your Git checkout to explore sample results. On a clean feature branch, use the following commands to view real evidence.

```sh
patchproof check --head HEAD --format json --output proof.json
patchproof report proof.json --output proof.html
```

`demo` uses sample evidence. `report` reads a schema v1 check result, validates the shape and renders it without running repository code. Both commands require a new output path or `--output -` for standard output. See [demo walkthrough](../DEMO.md).

### View evidence after a nonzero check

A nonzero exit from `check` does not always mean there is no report. For example, a `not_proven` result exits with code 1 but still writes JSON. Avoid chaining `check && report`, which runs `report` only after a successful check. A setup or planning error may leave no JSON at all.

In a Bash or PowerShell script, use a fresh output directory outside your Git checkout on each run. Capture the exit code immediately, render only a report created by that run, and exit with the original check status, even if rendering fails. Retain the directory for reviewing the evidence; remove it when no longer needed. Run the script from the checkout you want to check. Add `--yes` only for a repository and commands you trust if running non-interactively.

**Bash** (save and run as a script, rather than sourcing it):

```bash
report_dir=$(mktemp -d) || exit 2
report="$report_dir/proof.json"
html="$report_dir/proof.html"

check_status=0
patchproof check --base origin/main --head HEAD --format json --output "$report" || check_status=$?

if [ -f "$report" ]; then
  if ! patchproof report "$report" --output "$html"; then
    printf 'Could not render report; check exit code: %s\n' "$check_status" >&2
  fi
  printf 'Report directory: %s\n' "$report_dir"
else
  printf 'No report created; inspect check diagnostics on stderr.\n' >&2
fi

exit "$check_status"
```

**PowerShell** (save as a `.ps1` script and run it):

```powershell
# Keep a nonzero native exit code from terminating this script before capture.
$PSNativeCommandUseErrorActionPreference = $false
$reportDir = Join-Path ([System.IO.Path]::GetTempPath()) ("patchproof-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $reportDir -ErrorAction Stop | Out-Null
$report = Join-Path $reportDir "proof.json"
$html = Join-Path $reportDir "proof.html"

patchproof check --base origin/main --head HEAD --format json --output $report
$checkStatus = $LASTEXITCODE

if (Test-Path -LiteralPath $report -PathType Leaf) {
    patchproof report $report --output $html
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Could not render report; check exit code: $checkStatus"
    }
    Write-Output "Report directory: $reportDir"
} else {
    Write-Warning "No report created; inspect check diagnostics on stderr."
}

exit $checkStatus
```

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
