# Contribute one regression test

[Suggest a fix without writing code](https://github.com/JayadityaVetsa/PatchProof/issues/new?template=benchmark.yml) or submit one small JSON file. A useful example can be inconclusive.

## Pick a case

Find a public, single-parent GitHub commit that changed both production code and a pytest, Vitest or Jest regression test. Choose a project that runs from its root. Check the commit SHA against this folder and [the original manifest](../manifest.json). Avoid private data, unpublished vulnerabilities, credentials and services that need accounts.

## Create the file

From a PatchProof checkout with Node 22.18+ or 24.11+, Git and Corepack, install dependencies and build once.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
```

Replace the uppercase arguments below. Use the full 40-character SHAs of the parent and fix. Use `javascript` for Jest or Vitest. The ID should be short, lowercase and hyphenated.

```sh
corepack pnpm benchmark:add my-case OWNER/REPO PARENT_SHA FIX_SHA python "Describe the behavior fixed"
node scripts/community-cases.mjs validate
node scripts/run-benchmark.mjs --case my-case --mode inspect
```

Open `artifacts/benchmark/my-case.inspect.json`. Verify the changed test appears and check whether selection is by case or file. Inspect downloads code and reads sources. To try an existing example without adding a case, run `node scripts/run-benchmark.mjs --case icecream-0a50c21 --mode inspect`.

The default uses native adapter setup. For Python, an optional `dependencies` list selects editable installation with pytest 8.4.2 plus the listed packages. Use distribution names or exact numeric pins. An empty list still selects this explicit setup. See [Flask](flask-7203fea.json). If the historical suite needs a specific pytest version, set `pytest` to an exact version such as `9.1.1`. The optional `python` field selects the interpreter for the hosted workflow (3.10–3.14, or experimental 3.15). For local runs, select the same interpreter with `PATCHPROOF_PYTHON`. Custom commands and URLs are rejected.

If the test needs a data file added in the fix, list its exact path in `support`, for example `"support": ["tests/data/input.json"]`. Only changed PDF, CSV, JSON and text fixtures under `tests/` are accepted. Treat fixtures as untrusted input. Native tools like Ghostscript may also be needed to reproduce a project's full suite.

## Submit

Commit only `benchmarks/community/my-case.json`. Link the upstream commit, explain which assertion should fail, include the observed selection and mention any setup needs. Leave raw logs out of the PR. CI checks the data. Maintainers review the upstream source and setup before dispatching a check.

**Execution runs upstream code.** Use a disposable, secret-free runner. Never run an unreviewed contribution with write credentials. Maintainers can select **Historical benchmarks → Run workflow → community → check** on the trusted main branch, entering one case ID. To archive a run, download the artifacts with `gh run download RUN_ID -D artifacts/replay` and run `node scripts/summarize-community.mjs artifacts/replay RUN_ID artifacts/results.json`. Review all test IDs for sensitive data. Review both clean suites, test IDs and diagnostics before publishing. A successful workflow only means it recorded results.
