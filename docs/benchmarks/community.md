# Would the changed test catch the bug?

We replayed one historical fix in each of **30 Python repositories**. In the [latest development run](./comparison.md), 21 fixes earned proof, 5 were not proven, 3 remained inconclusive and 1 had no selected tests. Start with [IceCream's timer](./timer.md) for a single assertion.

## Controlled replay comparison for 0.1.5

We ran the same 30 pinned fixes and 60 selected test targets on public GitHub runners, first with [v0.1.4](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52030535238) and then with [reviewed failure rules](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52031455427). We checked the upstream revisions and selected IDs for every pair. These are two complete runs. No result was replaced with a better retry.

| Unit         | Run        | Proven | Not proven | Inconclusive | No tests |
| ------------ | ---------- | -----: | ---------: | -----------: | -------: |
| Fixes        | Baseline   |     13 |          3 |           13 |        1 |
| Fixes        | Controlled |     17 |          4 |            8 |        1 |
| Test targets | Baseline   |     33 |          6 |           21 |        0 |
| Test targets | Controlled |     42 |          6 |           12 |        0 |

The [rules](https://github.com/JayadityaVetsa/PatchProof/blob/4f3758026eb7f9a5decab99b5489fdc0a76549ff/benchmarks/controlled-replays.json) were written after inspecting baseline failures. They are case-specific and opt-in. These numbers measure what the extra evidence resolves on this sample. They cannot estimate automatic detection on unseen projects or a population false-positive rate.

| Case        | New evidence                                                                                                                   | Result       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| Boltons     | The histogram calculation divided by a maximum count of zero.                                                                  | Proven       |
| Flask       | The IPv6 parameter hit the port conversion error.                                                                              | Proven       |
| Jinja       | The assigned template variable was undefined.                                                                                  | Proven       |
| Marshmallow | Both scalar and list parameters raised the expected nested validation errors.                                                  | Proven       |
| Inflect     | The word-count case is proven. A second test passed on both revisions.                                                         | Not proven   |
| jsonschema  | Four additional cases now verify, bringing the total to 9/9. The base suite still has five errors outside the targeted checks. | Inconclusive |

For jsonschema we fixed `PYTHONHASHSEED=0` on both sides of the controlled run to stabilize the order of mixed keys. Each of the four cases checks the validator class, schema, typed input, original error site and fixed validation keyword. A valid control must pass twice. The [control tests](https://github.com/JayadityaVetsa/PatchProof/blob/4f3758026eb7f9a5decab99b5489fdc0a76549ff/scripts/test-controlled-replays.mjs) exercise jsonschema 4.19.1 and 4.19.2. All four positive pairs matched and none of 32 negative pairs qualified, including unrelated sorting that raises the same exception.

The other seven inconclusive fixes involve missing locale data (Babel), missing suite data (referencing), unsupported test collection (JMESPath), diagram test failures and mixed outcomes (pyparsing), suite timeouts (cattrs and filelock), and an unverified queue failure (watchdog). We kept all suite checks enabled.

## Earlier results

Across the 30 fixes we recorded 13 proven, 3 not proven, 13 inconclusive and 1 with no selected tests. Counts use the last attempt for each fix, regardless of whether the outcome improved. Targets show how many selected tests earned proof. Suites show base → head. An error means the suite could not be reliably classified. A fail represents an assertion failure. A proven aggregate can coexist with two failing suites, so review the individual logs.

| Original commit                                                                                                                   | Aggregate    | Targets | Suites            | What happened                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------: | ----------------- | --------------------------------------------------------------------------------- |
| [agronholm/anyio](https://github.com/agronholm/anyio/commit/ba743cfc2eba8b5597bf58f6e7bc1fede69e19f4)                             | proven       |   6 / 6 | pass → pass       | All six cache checks proved after matching pytest and shortening temporary paths. |
| [pypa/build](https://github.com/pypa/build/commit/3596ade60c65576cdb102306f7b8f4cb516a7e59)                                       | proven       |   1 / 1 | pass → pass       | The new report respects the file creation mask.                                   |
| [encode/httpcore](https://github.com/encode/httpcore/commit/10a658221deb38a4c5b16db55ab554b0bf731707)                             | proven       |   2 / 2 | pass → pass       | Loading pytest-trio enabled the async tests.                                      |
| [gruns/icecream](https://github.com/gruns/icecream/commit/0a50c2123d991da0076205beba014732f600fd12)                               | proven       |   1 / 1 | pass → pass       | Timer formatting at a rounding boundary.                                          |
| [python-trio/outcome](https://github.com/python-trio/outcome/commit/85502c58ef32ddec7c8bc237cafaaaf402dc71c9)                     | proven       |   1 / 1 | pass → pass       | Unwrapping no longer retains the captured error.                                  |
| [pypa/packaging](https://github.com/pypa/packaging/commit/17517100c95af0ffb8ad304c1cca77258c35c29b)                               | proven       |   1 / 1 | pass → pass       | iPadOS platform tags after adding test dependencies.                              |
| [jsvine/pdfplumber](https://github.com/jsvine/pdfplumber/commit/e15ed98a2677910c4704eacde21ee197a3422cf5)                         | proven       |   1 / 1 | pass → pass       | The changed PDF fixture and Ghostscript restored the replay.                      |
| [pytest-dev/pluggy](https://github.com/pytest-dev/pluggy/commit/4d6b10d28b7af1b0a64e19cd2a709d519f2e06f4)                         | proven       |   1 / 1 | pass → pass       | Declined plugin distribution tracking.                                            |
| [PyCQA/pyflakes](https://github.com/PyCQA/pyflakes/commit/d5e0b3de37e90ad3cd001bb894cda8fb7398233e)                               | proven       |   1 / 1 | pass → pass       | Python 3.15 enabled a skipped lazy-import test (experimental).                    |
| [pytest-dev/pytest-xdist](https://github.com/pytest-dev/pytest-xdist/commit/826abc766a86e7e3a4b9ebc39941a71a61d8c279)             | proven       |   4 / 4 | pass → pass       | All four targets proved. Isolated temporary projects restored the nested suite.   |
| [theskumar/python-dotenv](https://github.com/theskumar/python-dotenv/commit/bad5771ce54fd643538f177aab1465e4375e2039)             | proven       |   1 / 1 | pass → pass       | Parser recovery after invalid CRLF lines.                                         |
| [python-attrs/attrs](https://github.com/python-attrs/attrs/commit/35eb9d15f8ed9523426c4179016e82fb40b29ea0)                       | not_proven   |   1 / 2 | pass → pass       | One target passed on both revisions.                                              |
| [mahmoud/boltons](https://github.com/mahmoud/boltons/commit/2873144dc5646331e9466893424fd7b42334d25e)                             | inconclusive |   2 / 3 | pass → pass       | Two tests proved. The third raised ZeroDivisionError.                             |
| [dateutil/dateutil](https://github.com/dateutil/dateutil/commit/d23ff760f8448b51579016d96f39590018445724)                         | proven       |   1 / 1 | fail → fail       | The ordinal-day target proved. Both suites had time zone assertion failures.      |
| [python-jsonschema/jsonschema](https://github.com/python-jsonschema/jsonschema/commit/8cff13d0e8b7d92980bdab69e47805167c9aa305)   | inconclusive |   5 / 9 | error → pass      | Five targets proved. Other base cases raised TypeError.                           |
| [tox-dev/platformdirs](https://github.com/tox-dev/platformdirs/commit/0b4de5f51b8ca3c8b33264eb650aed0254fd21e5)                   | not_proven   |   1 / 2 | pass → pass       | One target already passed. An unrelated async plugin affected earlier suite runs. |
| [pypa/pyproject-hooks](https://github.com/pypa/pyproject-hooks/commit/f71a8f5399859a9a989c51cd13a456f21f98d947)                   | proven       |   1 / 1 | fail → fail       | Path pollution target proved. Both suites failed assertions.                      |
| [encode/starlette](https://github.com/encode/starlette/commit/bc833498bbcb1d0acc8dc328a037d28f08e0dc4b)                           | not_proven   |   1 / 2 | fail → fail       | One target already passed. Both suites failed assertions.                         |
| [gorakhargosh/watchdog](https://github.com/gorakhargosh/watchdog/commit/ca5d24bec12be804d59b36c56429cb034efef7af)                 | inconclusive |   1 / 3 | pass → pass       | One test proved. Another hit an empty event queue.                                |
| [python-babel/babel](https://github.com/python-babel/babel/commit/fcead2cc43a5a07027259abedc469cdd94c651e8)                       | inconclusive |   0 / 2 | error → error     | Locale data was unavailable.                                                      |
| [python-attrs/cattrs](https://github.com/python-attrs/cattrs/commit/354a1419f116c8e001bb01d4823eba71b3732855)                     | inconclusive |   0 / 3 | timeout → timeout | Both full suites timed out. The old converter raised TypeError.                   |
| [tox-dev/filelock](https://github.com/tox-dev/filelock/commit/5249496f29f849cf764e0c059da709ffb294a98c)                           | inconclusive |   0 / 3 | timeout → timeout | Both full suites timed out. A missing expected exception is ambiguous.            |
| [pallets/flask](https://github.com/pallets/flask/commit/7203feabf723edae0286ae5dc64fec8ac4c91735)                                 | inconclusive |   0 / 1 | pass → pass       | IPv6 parsing raised ValueError on the parent.                                     |
| [jaraco/inflect](https://github.com/jaraco/inflect/commit/fe40350e5a7d7f86a8e9077be5d86266ca3c9152)                               | inconclusive |   0 / 2 | pass → pass       | The parent raised IndexError during postprocessing.                               |
| [pallets/jinja](https://github.com/pallets/jinja/commit/66587ce989e5a478e0bb165371fa2b9d42b7040f)                                 | inconclusive |   0 / 1 | pass → pass       | Template evaluation raised UndefinedError.                                        |
| [jmespath/jmespath.py](https://github.com/jmespath/jmespath.py/commit/4a521f877596fbd22abad0f9a021c879aa97f900)                   | inconclusive |   0 / 1 | error → error     | Python 3.11 restored imp. Legacy yield tests still block collection.              |
| [marshmallow-code/marshmallow](https://github.com/marshmallow-code/marshmallow/commit/5761beab3985d654d712f9326e08bfb2e2ec9c4c)   | inconclusive |   0 / 1 | pass → pass       | The parent raised ValidationError while loading a nested field.                   |
| [pyparsing/pyparsing](https://github.com/pyparsing/pyparsing/commit/d979037e1851d3535884989f00dd45f9ad6f28fd)                     | inconclusive |   0 / 2 | error → error     | The original iterator handling raised IndexError.                                 |
| [python-jsonschema/referencing](https://github.com/python-jsonschema/referencing/commit/1357a73d481fdafaa35b4c62f344b56a9d6fa9e3) | inconclusive |   0 / 1 | error → error     | External suite data missing, plus a parent pointer exception.                     |
| [hukkin/tomli](https://github.com/hukkin/tomli/commit/9e56735f2273c2341399932b76c0d717059db61b)                                   | no_tests     |   0 / 0 | pass → pass       | No eligible changed target was selected.                                          |

## What blocked a verdict?

Of the 13 inconclusive fixes, 0 had only a suite problem, 6 had only an inconclusive target and 7 had both. A suite problem can hide a useful individual result. Expand the test evidence before judging the patch.

- **Test environment.** Missing packages, generated locale files and external data can prevent collection. Matching upstream versions helped HTTPcore and Pyflakes. The Python 3.15 replay is experimental.
- **Unexpected exceptions.** In Flask the original IPv6 parser raised ValueError. A traceback can be useful in review even when it cannot establish an assertion failure.
- **Mixed outcomes.** One passing-before-and-after test can keep a fix from earning aggregate proof. Check the target column before interpreting the result.

## Attempts and evidence

We chose single-parent fixes with production and test changes from repositories with GitHub workflows. This deliberately selected sample measures neither general accuracy nor adoption. The projects did not participate in these runs.

The first 30 runs used PatchProof 0.1.1, Ubuntu, Python 3.12 and pytest 8.4.2. Five were proven and 24 inconclusive. We retried specific setup and runtime problems. The last two rounds used a development build with isolated pytest directories. Round four included IceCream as a passing control. The npm 0.1.1 binary predates the isolation change. No proof rules changed. Sources are pinned, but runners and dependencies can drift.

| Round                                                                                                                   | Jobs | Reproduction                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | ---: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Initial environment](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51682855106)                            |   30 | [Inputs](https://github.com/JayadityaVetsa/PatchProof/tree/67d982733d73510a15196e24cad36a65369a2421/benchmarks/community) · [Outcomes](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community-first.json)     |
| [Extra test dependencies](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51683616579)                        |   12 | [Inputs](https://github.com/JayadityaVetsa/PatchProof/tree/b65c629a1da862c843a2cd6477c3fd74e15ec414/benchmarks/community) · [Outcomes](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community-retries.json)   |
| [Runtime and plugin versions](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51684866651)                    |    9 | [Inputs](https://github.com/JayadityaVetsa/PatchProof/tree/2db619f7e3d0ccdef93d727f17f93f9023a63ecd/benchmarks/community) · [Outcomes](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community-runtime.json)   |
| [Isolated pytest temp roots and fixture repairs](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51685842680) |    6 | [Inputs](https://github.com/JayadityaVetsa/PatchProof/tree/d69be9ae9795ba35d1f1602562381f4be5716021/benchmarks/community) · [Outcomes](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community-isolation.json) |
| [Remove unused async plugin](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51686425178)                     |    1 | [Inputs](https://github.com/JayadityaVetsa/PatchProof/tree/be0789b015a9e2995240876602d03d8a907f240c/benchmarks/community) · [Outcomes](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community-plugin.json)    |

### Complete attempt history

A dash means the case was not scheduled in that round. Unsuccessful attempts stay visible.

| Case ID                 | Initial      | Dependencies | Runtime      | Isolation    | Plugin     |
| ----------------------- | ------------ | ------------ | ------------ | ------------ | ---------- |
| anyio-ba743cf           | inconclusive | inconclusive | inconclusive | proven       | —          |
| build-3596ade           | proven       | —            | —            | —            | —          |
| httpcore-10a6582        | inconclusive | —            | proven       | —            | —          |
| icecream-0a50c21        | proven       | —            | —            | proven       | —          |
| outcome-85502c5         | proven       | —            | —            | —            | —          |
| packaging-1751710       | inconclusive | proven       | —            | —            | —          |
| pdfplumber-e15ed98      | inconclusive | inconclusive | inconclusive | proven       | —          |
| pluggy-4d6b10d          | proven       | —            | —            | —            | —          |
| pyflakes-d5e0b3d        | inconclusive | —            | proven       | —            | —          |
| pytest-xdist-826abc7    | inconclusive | —            | inconclusive | proven       | —          |
| python-dotenv-bad5771   | proven       | —            | —            | —            | —          |
| attrs-35eb9d1           | not_proven   | —            | —            | —            | —          |
| boltons-2873144         | inconclusive | —            | —            | —            | —          |
| dateutil-d23ff76        | inconclusive | —            | inconclusive | proven       | —          |
| jsonschema-8cff13d      | inconclusive | —            | —            | —            | —          |
| platformdirs-0b4de5f    | inconclusive | inconclusive | —            | inconclusive | not_proven |
| pyproject-hooks-f71a8f5 | inconclusive | proven       | —            | —            | —          |
| starlette-bc83349       | inconclusive | inconclusive | not_proven   | —            | —          |
| watchdog-ca5d24b        | inconclusive | inconclusive | —            | —            | —          |
| babel-fcead2c           | inconclusive | —            | —            | —            | —          |
| cattrs-354a141          | inconclusive | inconclusive | inconclusive | —            | —          |
| filelock-5249496        | inconclusive | inconclusive | —            | —            | —          |
| flask-7203fea           | inconclusive | —            | —            | —            | —          |
| inflect-fe40350         | inconclusive | —            | —            | —            | —          |
| jinja-66587ce           | inconclusive | inconclusive | —            | —            | —          |
| jmespath-py-4a521f8     | inconclusive | —            | inconclusive | —            | —          |
| marshmallow-5761bea     | inconclusive | —            | —            | —            | —          |
| pyparsing-d979037       | inconclusive | inconclusive | —            | —            | —          |
| referencing-1357a73     | inconclusive | —            | —            | —            | —          |
| tomli-9e56735           | inconclusive | no_tests     | —            | —            | —          |

[Reproduce a case or submit a new one](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community/README.md) · [Earlier 29 fixes](/benchmarks/) · [Diagnose an inconclusive result](/troubleshooting/)
