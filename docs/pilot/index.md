# Try PatchProof on one real fix

We're looking for five developers to try one change with pytest, Vitest or Jest. Pick a bug you already fixed. Would the test you added have caught it?

**Free, local and no signup.** No telemetry or report upload. [Explore the sample report](/patchproof-demo.html) if you want to see the output first.

## 1. Choose a change

Use a trusted checkout with a clean feature branch, a committed fix and a changed test. Have `main` or `origin/main` locally. You'll need Git and Node 22.13+ or 24. For pytest, install Python 3.10–3.14 with pip and venv.

```sh
npx @jayadityavetsa/patchproof@latest inspect --head HEAD
```

Check the base and head revisions, selected test IDs and setup commands. If the change is already merged, pass the fix SHA as `--head` and its parent SHA as `--base` in both commands.

## 2. Run the check

```sh
npx @jayadityavetsa/patchproof@latest check --head HEAD
```

Review the plan before approving it. Setup and tests execute with your permissions. Use a disposable environment without secrets for unfamiliar code.

- **Proven** means the selected test failed an assertion on the old code and passed after the fix. Check that the assertion matches the bug.
- **Not proven** can mean the test already passed before the fix.
- **Inconclusive** means evidence is missing. Check whether a target or the full suite was affected, then [troubleshoot the run](/troubleshooting/).

[See all verdicts](/statuses/) · [Use the GitHub Action instead](/github-action/)

## 3. Tell us what happened

[Share one sentence in the pilot thread](https://github.com/JayadityaVetsa/PatchProof/issues/66) or use the [short feedback form](https://github.com/JayadityaVetsa/PatchProof/issues/new?template=pilot.yml). Did the result change your review? Did setup get in the way? A failed first attempt helps too.

Feedback is optional. The issue and your GitHub username are public. No repository link or logs needed. Please leave out private details and raw reports. We count independent developers who report running a real check separately from demos, downloads and installation attempts.
