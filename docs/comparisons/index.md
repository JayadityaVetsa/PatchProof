# Compared with adjacent tools

PatchProof complements ordinary CI, coverage, mutation testing, and test-impact analysis.

| Tool category        | Primary question                                                        |
| -------------------- | ----------------------------------------------------------------------- |
| Ordinary CI          | Does the current revision pass its test suite?                          |
| Patch/diff coverage  | Did tests execute changed lines?                                        |
| Mutation testing     | Do tests detect generated code mutations?                               |
| Test-impact analysis | Which tests are likely relevant to changed code?                        |
| PatchProof           | Does the submitted changed test fail on the real base and pass on head? |

These tools can be used together. PatchProof does not claim broader correctness than its base/head evidence supports.

## Tools that rerun a patch

| Tool                                                                        | What to consider                                                                                                                                               |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [delivery-verifier](https://github.com/clean99/delivery-verifier)           | Checks assertion-only failure and executed success, with phase checks for supported runners. Its documented direct runner set includes unittest and node:test. |
| [testdelta](https://github.com/mertdotdev/testdelta)                        | Uses worktrees to compare changed tests. Its limitations count a test that cannot load on base as a failure.                                                   |
| [ProofCheck](https://github.com/marketplace/actions/proofcheck-pr-evidence) | Connects PR claims to evidence and changed code, including checks for issue-fix claims.                                                                        |

PatchProof focuses on reviewing individual changed tests in pytest, Vitest and Jest. Each report keeps the clean suite outcome separate from the target comparisons. Use the offline viewer to inspect a failure without rerunning the contributor's code. The [benchmark](../benchmarks/index.md) measures PatchProof on its own fixtures. It is not a comparative performance study.
