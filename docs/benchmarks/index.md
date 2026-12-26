# Benchmarks

[Why a missing letter matters in pycountry](./pycountry.md) shows how two expected exceptions earn proof while a separate guard passes on both revisions.

[30 more upstream replays](./community.md) · [IceCream timer case study](./timer.md) · [Submit a case](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community/README.md)

## Earlier replays

| Upstream fix                                                                                                                | Before the fix                                                             | After the fix                                         | Scope           |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------- | --------------- |
| [Werkzeug URL formatting](https://github.com/pallets/werkzeug/commit/f88164a271dd3e86a3241389ddc5c53eca4b9e4a)              | Building a URL for 0.00001 returned `/1e-05`                               | The assertion rejecting scientific notation passed    | Individual test |
| [more-itertools seekable](https://github.com/more-itertools/more-itertools/commit/6b1907de293a655fb77881bf81948f95fd15bd7c) | Peeking with a zero-length cache lost the first item, returning `[20, 30]` | The test file passed with the expected `[10, 20, 30]` | Whole file      |

Both clean suites passed on both revisions. Of 19 fixes replayed in December, 10 were proven (4 at case level and 6 at file level), 8 were inconclusive and 1 was mixed. The mixed fix had one proven test and one that already passed, yielding `not_proven` overall. The additional 10 June runs were all inconclusive overall.

[Recorded assertions and suite outcomes](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/replay.json) · [Reproduction instructions](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/README.md)

## Local correctness checks

From a built checkout, run `node scripts/benchmark-local.mjs --runs 1`. Nine Git fixtures exercise the bundled CLI and real Vitest. They cover overlapping test names, punctuation, runtime errors, skipped tests and a passing target alongside a failing suite. Each sample checks individual verdicts, suite health, the aggregate and the process exit code. The local run needs no network after dependency installation.

See the [fixture definitions and measurement protocol](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/local/README.md). Read the raw results at `artifacts/local-benchmark.json`.

## Historical cases

The historical benchmark evaluates pinned bug-fix commits. Inspection clones repositories and reads sources. Check mode also installs dependencies and runs upstream code. Use a disposable runner without credentials. The projects do not endorse the results.

Each historical record includes the following fields.

- Repository and immutable base/head SHAs.
- Adapter and explicit commands.
- Selection reasons and granularity.
- Expected and actual canonical status.
- Duration, fallbacks, unsupported cases, and false-negative causes.

Results are generated from [`benchmarks/manifest.json`](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/manifest.json). Unsupported and inconclusive cases remain visible rather than being excluded.

### First full run

The first full run evaluated ten repositories on June 20, 2026.

- Two repositories produced a targeted `proven` result under the earlier rules. The Zod command targeted a file containing four selected tests, so the archive cannot establish four independent proofs.
- Two repositories produced `not_proven` targeted evidence.
- Six repositories produced `inconclusive` targeted evidence.
- One case exposed a pre-execution nested-project transplant bug, which was fixed and rerun.
- All ten aggregate results remained `inconclusive` because the historical clean suites did not run reliably in the minimal modern environment.

See the [archived check results](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/check-results.json) and the [workflow run](https://github.com/JayadityaVetsa/PatchProof/actions/runs/27885630451). The table separates targeted and aggregate outcomes.

<!-- benchmark-summary:start -->

**29 fixes across 12 repositories.** Each link opens the upstream change. The [June archive](https://github.com/JayadityaVetsa/PatchProof/actions/runs/27885630451) used earlier evidence rules. The [December replay](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51679101527) used PatchProof 0.1.0-alpha.4 with native pytest targeting. Each row counts one fix, even when several tests changed.

| Upstream fix                                                                                                              | Scope      | Target verdicts          | Aggregate    |
| ------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------ | ------------ |
| [requests-file-wrapper](https://github.com/psf/requests/commit/6f205ff422bccd5e4c4fc0b64c5f3e7df5181db6)                  | archived   | inconclusive             | inconclusive |
| [click-fish-completion](https://github.com/pallets/click/commit/b7e5fd4cc7de70280eccd39f2bb956df617e5519)                 | archived   | not_proven               | inconclusive |
| [httpx-request-timeout](https://github.com/encode/httpx/commit/6d852d319acd5d97caf14037dff15ede04b37542)                  | archived   | inconclusive             | inconclusive |
| [pydantic-generator-max-length](https://github.com/pydantic/pydantic/commit/adf330b9eee0e8441b091872085e97e5bd29cc6b)     | archived   | inconclusive             | inconclusive |
| [pytest-initial-conftest](https://github.com/pytest-dev/pytest/commit/b375b79ec913630af83ceff58944347408a6534a)           | archived   | not_proven               | inconclusive |
| [axios-http-adapter-error](https://github.com/axios/axios/commit/b32880af48017457a1203ab2e63720902d3b71b3)                | archived   | proven                   | inconclusive |
| [zod-default-map-set-clone](https://github.com/colinhacks/zod/commit/34f601590351e5d3a57fe20c001155940ba65324)            | archived   | proven                   | inconclusive |
| [date-fns-chinese-month](https://github.com/date-fns/date-fns/commit/b9c5865edb7610c59e6b3694ed1e1691f4807688)            | archived   | inconclusive             | inconclusive |
| [vite-null-export-glob](https://github.com/vitejs/vite/commit/8b9f5cd9f19f6002e1323b10155ab943219e86aa)                   | archived   | inconclusive             | inconclusive |
| [vitest-inline-diff-config](https://github.com/vitest-dev/vitest/commit/5b81a63ff6f6cedbea3a9ef6d8b2f3e9d0465b6e)         | archived   | inconclusive             | inconclusive |
| [more-relative-seek](https://github.com/more-itertools/more-itertools/commit/9cb9bf106364ece6ec66890398dc82a723c850de)    | file       | proven                   | proven       |
| [more-range-hash](https://github.com/more-itertools/more-itertools/commit/c629214760c78c0a2235e896d335cccfb3a64466)       | file       | inconclusive             | inconclusive |
| [more-even-chunks](https://github.com/more-itertools/more-itertools/commit/fbd55137fe47b44f55190c3714c75f1b21bf834d)      | file       | inconclusive             | inconclusive |
| [more-replace-padding](https://github.com/more-itertools/more-itertools/commit/af341af7fd98bd77246930eed7260ee64f83201e)  | file       | proven                   | proven       |
| [more-unique-key](https://github.com/more-itertools/more-itertools/commit/71e070b35d8c136484e91189719c2a4eccd36fc3)       | file       | proven                   | proven       |
| [more-bucket-validator](https://github.com/more-itertools/more-itertools/commit/67fcf640477c78605580f5ee703a54c73c1e7a8a) | file       | proven                   | proven       |
| [more-falsy-exception](https://github.com/more-itertools/more-itertools/commit/def2dabea858b6ecb84ee0c52e6e07929f2c409c)  | file       | inconclusive             | inconclusive |
| [more-zero-cache](https://github.com/more-itertools/more-itertools/commit/6b1907de293a655fb77881bf81948f95fd15bd7c)       | file       | proven                   | proven       |
| [more-stable-minmax](https://github.com/more-itertools/more-itertools/commit/d992be0de9383ddcaae3a24866a2d96b52132b07)    | case, case | proven, proven           | proven       |
| [more-negative-slice](https://github.com/more-itertools/more-itertools/commit/958990e22c4ab6daf434d89cf2b86d7a4a7a9e3c)   | file       | proven                   | proven       |
| [more-empty-interleave](https://github.com/more-itertools/more-itertools/commit/f51a53bfd2fe9504063a33ef5f4a73e30d82d0e2) | file       | inconclusive             | inconclusive |
| [werkzeug-external-url](https://github.com/pallets/werkzeug/commit/884437aef93e543ebaff3b9cdbe857ee47e7e00c)              | case, case | proven, not_proven       | not_proven   |
| [werkzeug-float-notation](https://github.com/pallets/werkzeug/commit/f88164a271dd3e86a3241389ddc5c53eca4b9e4a)            | case       | proven                   | proven       |
| [werkzeug-bearer-space](https://github.com/pallets/werkzeug/commit/051fd66352cf8b3f0797249858068dedaead6d39)              | case       | proven                   | proven       |
| [werkzeug-headers](https://github.com/pallets/werkzeug/commit/afc4ea7b5e969d501194d8acdc88025f877a5510)                   | case       | proven                   | proven       |
| [werkzeug-ipv6-scope](https://github.com/pallets/werkzeug/commit/7326de64ea7d1ba783bb372144d59e7433113b68)                | case       | inconclusive             | inconclusive |
| [werkzeug-slash-redirect](https://github.com/pallets/werkzeug/commit/0b472374af1ab91000ea244a0da44d49c04c7cce)            | case       | inconclusive             | inconclusive |
| [werkzeug-type-conversion](https://github.com/pallets/werkzeug/commit/f516c4005c7c4510b61ae07969450771b929809d)           | case       | inconclusive             | inconclusive |
| [werkzeug-empty-upload](https://github.com/pallets/werkzeug/commit/a3a313a3a65d6404592aa2508a50f133e3d16e7c)              | case, case | inconclusive, not_proven | inconclusive |

<!-- benchmark-summary:end -->

## Local results

On Windows with Node 22.14.0 and Vitest 4.1.10, the baseline at `1dcb835` matched five of nine fixtures and returned three false proofs. The new implementation matched all nine with zero false proofs. This is a correctness check on a controlled set. It does not estimate a false-positive rate in other projects.
