# Troubleshooting

## Why is the result inconclusive?

Check the selected test and the clean suites separately. Even when a target is proven, an unreliable suite prevents an overall proof. A successful benchmark job only records the outcome.

| Symptom                                            | What to check                                                                                                                                                                           |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing module on both revisions                   | Compare the project's CI dependencies with the isolated setup printed by inspect. Add test extras to setup, then retry.                                                                 |
| Unknown pytest marker or async tests unable to run | Match the upstream Python and pytest versions. Install the plugin that registers the marker in both environments.                                                                       |
| Skipped target                                     | Check runtime guards, platform markers and optional features. Passing unrelated tests cannot compensate for a skipped target.                                                           |
| Base exception and head pass                       | Review the traceback. A crash can signal a real bug, but it does not establish the required assertion. Keep that evidence and check whether a public behavior can be asserted directly. |
| Target proven and suite inconclusive               | Inspect the two clean suite logs for collection errors, generated data or timeouts. Keep the suite enabled.                                                                             |

The development build adds `PP_TARGET_*` and `PP_SUITE_*` hints for these situations. They use common runner messages for troubleshooting only. Read the actual traceback to confirm the cause.

## Base and head are identical

Check out the feature branch and fetch history:

```sh
git fetch origin
git switch <feature-branch>
patchproof inspect --base origin/main --head HEAD
```

## Setup failed

PatchProof reports the redacted command, exit code, and bounded output. Check interpreter versions, registry access, native build requirements, and `.patchproof.yml`.

PatchProof does not reuse an active virtual environment. It locates a system Python and creates
`.patchproof-venv` independently for base and head. If the wrong interpreter is selected, set it
explicitly:

```powershell
$env:PATCHPROOF_PYTHON = "C:\Users\me\AppData\Local\Programs\Python\Python311\python.exe"
patchproof check --base origin/main --head HEAD
```

The selected interpreter must support `venv`. PatchProof does not silently download Python.

## npm cannot find a local tarball

Relative paths are resolved from the current directory. Prefer the public package:

```sh
npm install --global @jayadityavetsa/patchproof
```

## Shallow history

Fetch full history in CI:

```yaml
- uses: actions/checkout@93cb6efe18208431cddfb8368fd83d5badbf9bfd
  with:
    fetch-depth: 0
```
