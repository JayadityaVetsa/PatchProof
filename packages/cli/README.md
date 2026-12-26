# @jayadityavetsa/patchproof

Prove that a changed pytest, Jest, or Vitest regression test fails before the fix and passes after it.

**[Try PatchProof on one real fix](https://jayadityavetsa.github.io/PatchProof/pilot/)** · We’re looking for five developers to try a change and tell us whether the result helped. Free and local. No signup or report upload.

```console
npm install --global @jayadityavetsa/patchproof
patchproof inspect --head HEAD
patchproof check --head HEAD
```

From a Git checkout, run `npx @jayadityavetsa/patchproof init`. Review and commit `.github/workflows/patchproof.yml`. Existing files are preserved. The workflow runs on pull requests and fails on regressions, still-failing tests or execution errors. To require proof, set `fail-on: non-proven`. Use ephemeral runners without secrets because setup and tests execute contributor code.

Setup failures exit 3 and can stop the run before a report is written. Timeouts, crashes, collection failures and unrecognized default runner output prevent proof.

For pytest projects, PatchProof creates independent base/head virtual environments and does not
reuse an unrelated active Python environment. Set `PATCHPROOF_PYTHON` when you need a specific
system interpreter.

- [Interactive demo](https://jayadityavetsa.github.io/PatchProof/patchproof-demo.html)
- [Replay a real pycountry fix with expected pytest exceptions](https://jayadityavetsa.github.io/PatchProof/benchmarks/pycountry.html)
- [Documentation](https://jayadityavetsa.github.io/PatchProof/)
- [Source and GitHub Action](https://github.com/JayadityaVetsa/PatchProof)
- [Security model](https://jayadityavetsa.github.io/PatchProof/security/)
- [Public benchmarks](https://jayadityavetsa.github.io/PatchProof/benchmarks/)

Apache-2.0. No telemetry, hosted account, required AI service, or postinstall script.

## Offline viewer

Run `patchproof demo --output example.html` outside your Git checkout to explore sample results. On a clean feature branch, use the following commands to view real evidence.

```sh
patchproof check --head HEAD --format json --output proof.json
patchproof report proof.json --output proof.html
```

Open an HTML file locally, filter by result, and compare base and head output. The sample uses fictional results. For a real check, review the command plan first. Reports can contain project-specific details even after redaction.
