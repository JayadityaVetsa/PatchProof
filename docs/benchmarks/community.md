# 30 Python fixes replayed with PatchProof 0.1.1

**Six fixes had a proven target and both clean suites passed.** Start with [the IceCream timer](./timer.md). A seventh fix, pyproject-hooks, earned a proven aggregate with pre-existing suite failures on both sides. Review suite health separately.

We selected one public, single-parent fix per project with an implementation change, a test change and GitHub workflows in the repository. We chose cases from Git history before running them. These projects have no implied affiliation with PatchProof. This Python sample cannot estimate general accuracy or adoption.

| Latest outcome per fix | Fixes |
| ---------------------- | ----: |
| Proven                 |     7 |
| Not proven             |     1 |
| Inconclusive           |    21 |
| No tests selected      |     1 |

The [initial run](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51682855106) produced five proven results, one not proven and 24 inconclusive. We [retried 12 cases](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51683616579) with extra dependencies. The table keeps both attempts. We count the retry whenever present, even when it still failed. A dash means no retry. Targets show how many selected tests earned proof in the last attempt. Suites show base → head. An error means PatchProof could not reliably classify the suite.

| Upstream fix                                                                                                                      | First        | Retry        | Targets | Suites            | Observation                                                  |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ | ------: | ----------------- | ------------------------------------------------------------ |
| [pypa/build](https://github.com/pypa/build/commit/3596ade60c65576cdb102306f7b8f4cb516a7e59)                                       | proven       | —            |   1 / 1 | pass → pass       | Report file permissions under umask.                         |
| [gruns/icecream](https://github.com/gruns/icecream/commit/0a50c2123d991da0076205beba014732f600fd12)                               | proven       | —            |   1 / 1 | pass → pass       | Timer formatting at a rounding boundary.                     |
| [python-trio/outcome](https://github.com/python-trio/outcome/commit/85502c58ef32ddec7c8bc237cafaaaf402dc71c9)                     | proven       | —            |   1 / 1 | pass → pass       | Exception unwrapping and reference cycles.                   |
| [pypa/packaging](https://github.com/pypa/packaging/commit/17517100c95af0ffb8ad304c1cca77258c35c29b)                               | inconclusive | proven       |   1 / 1 | pass → pass       | iPadOS platform tags after adding test dependencies.         |
| [pytest-dev/pluggy](https://github.com/pytest-dev/pluggy/commit/4d6b10d28b7af1b0a64e19cd2a709d519f2e06f4)                         | proven       | —            |   1 / 1 | pass → pass       | Declined plugin distribution tracking.                       |
| [theskumar/python-dotenv](https://github.com/theskumar/python-dotenv/commit/bad5771ce54fd643538f177aab1465e4375e2039)             | proven       | —            |   1 / 1 | pass → pass       | CRLF recovery in the parser.                                 |
| [agronholm/anyio](https://github.com/agronholm/anyio/commit/ba743cfc2eba8b5597bf58f6e7bc1fede69e19f4)                             | inconclusive | inconclusive |   1 / 6 | error → error     | Separate cache behavior from async suite setup.              |
| [python-attrs/attrs](https://github.com/python-attrs/attrs/commit/35eb9d15f8ed9523426c4179016e82fb40b29ea0)                       | not_proven   | —            |   1 / 2 | pass → pass       | One target passed on both revisions.                         |
| [mahmoud/boltons](https://github.com/mahmoud/boltons/commit/2873144dc5646331e9466893424fd7b42334d25e)                             | inconclusive | —            |   2 / 3 | pass → pass       | Two targets proved, one remained uncertain.                  |
| [dateutil/dateutil](https://github.com/dateutil/dateutil/commit/d23ff760f8448b51579016d96f39590018445724)                         | inconclusive | —            |   1 / 1 | error → error     | The ordinal-day check proved. Investigate suite setup.       |
| [encode/httpcore](https://github.com/encode/httpcore/commit/10a658221deb38a4c5b16db55ab554b0bf731707)                             | inconclusive | —            |   1 / 2 | error → error     | One keepalive test proved. Check the async environment.      |
| [python-jsonschema/jsonschema](https://github.com/python-jsonschema/jsonschema/commit/8cff13d0e8b7d92980bdab69e47805167c9aa305)   | inconclusive | —            |   5 / 9 | error → pass      | Five checks proved. Review the other four and base suite.    |
| [tox-dev/platformdirs](https://github.com/tox-dev/platformdirs/commit/0b4de5f51b8ca3c8b33264eb650aed0254fd21e5)                   | inconclusive | inconclusive |   1 / 2 | error → error     | Check subprocess setup and the second target.                |
| [pypa/pyproject-hooks](https://github.com/pypa/pyproject-hooks/commit/f71a8f5399859a9a989c51cd13a456f21f98d947)                   | inconclusive | proven       |   1 / 1 | fail → fail       | Path pollution target proved. Both suites failed assertions. |
| [pytest-dev/pytest-xdist](https://github.com/pytest-dev/pytest-xdist/commit/826abc766a86e7e3a4b9ebc39941a71a61d8c279)             | inconclusive | —            |   4 / 4 | error → error     | Four checks proved. Investigate the worker suite.            |
| [gorakhargosh/watchdog](https://github.com/gorakhargosh/watchdog/commit/ca5d24bec12be804d59b36c56429cb034efef7af)                 | inconclusive | inconclusive |   1 / 3 | pass → pass       | One target proved. Review remaining event tests.             |
| [python-babel/babel](https://github.com/python-babel/babel/commit/fcead2cc43a5a07027259abedc469cdd94c651e8)                       | inconclusive | —            |   0 / 2 | error → error     | Locale data was unavailable.                                 |
| [python-attrs/cattrs](https://github.com/python-attrs/cattrs/commit/354a1419f116c8e001bb01d4823eba71b3732855)                     | inconclusive | inconclusive |   0 / 3 | error → error     | Resolve the BSON import before retesting.                    |
| [tox-dev/filelock](https://github.com/tox-dev/filelock/commit/5249496f29f849cf764e0c059da709ffb294a98c)                           | inconclusive | inconclusive |   0 / 3 | timeout → timeout | Both suites exceeded the time limit.                         |
| [pallets/flask](https://github.com/pallets/flask/commit/7203feabf723edae0286ae5dc64fec8ac4c91735)                                 | inconclusive | —            |   0 / 1 | pass → pass       | IPv6 parsing raised ValueError on the parent.                |
| [jaraco/inflect](https://github.com/jaraco/inflect/commit/fe40350e5a7d7f86a8e9077be5d86266ca3c9152)                               | inconclusive | —            |   0 / 2 | pass → pass       | Review the postprocessing targets separately.                |
| [pallets/jinja](https://github.com/pallets/jinja/commit/66587ce989e5a478e0bb165371fa2b9d42b7040f)                                 | inconclusive | inconclusive |   0 / 1 | pass → pass       | Template evaluation raised UndefinedError.                   |
| [jmespath/jmespath.py](https://github.com/jmespath/jmespath.py/commit/4a521f877596fbd22abad0f9a021c879aa97f900)                   | inconclusive | —            |   0 / 1 | error → error     | The suite imports the removed imp module.                    |
| [marshmallow-code/marshmallow](https://github.com/marshmallow-code/marshmallow/commit/5761beab3985d654d712f9326e08bfb2e2ec9c4c)   | inconclusive | —            |   0 / 1 | pass → pass       | Pluck raised ValidationError with an empty key.              |
| [jsvine/pdfplumber](https://github.com/jsvine/pdfplumber/commit/e15ed98a2677910c4704eacde21ee197a3422cf5)                         | inconclusive | inconclusive |   0 / 1 | error → error     | The suite still needs pandas.                                |
| [PyCQA/pyflakes](https://github.com/PyCQA/pyflakes/commit/d5e0b3de37e90ad3cd001bb894cda8fb7398233e)                               | inconclusive | —            |   0 / 1 | pass → pass       | Verify the Python version for lazy imports.                  |
| [pyparsing/pyparsing](https://github.com/pyparsing/pyparsing/commit/d979037e1851d3535884989f00dd45f9ad6f28fd)                     | inconclusive | inconclusive |   0 / 2 | error → error     | Investigate the tuple attribute error.                       |
| [python-jsonschema/referencing](https://github.com/python-jsonschema/referencing/commit/1357a73d481fdafaa35b4c62f344b56a9d6fa9e3) | inconclusive | —            |   0 / 1 | error → error     | The external referencing suite was unavailable.              |
| [encode/starlette](https://github.com/encode/starlette/commit/bc833498bbcb1d0acc8dc328a037d28f08e0dc4b)                           | inconclusive | inconclusive |   0 / 2 | error → error     | Resolve the conftest import before evaluating static files.  |
| [hukkin/tomli](https://github.com/hukkin/tomli/commit/9e56735f2273c2341399932b76c0d717059db61b)                                   | inconclusive | no_tests     |   0 / 0 | pass → pass       | No eligible changed target was selected.                     |

## Reproduce a case

Use the [submission guide](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community/README.md) and select a case from the [catalog](https://github.com/JayadityaVetsa/PatchProof/tree/main/benchmarks/community). For example, after building PatchProof, run the following in a disposable environment without credentials. Check mode runs upstream code automatically.

```sh
node scripts/run-benchmark.mjs --case icecream-0a50c21 --mode check
```

We used GitHub-hosted Ubuntu, Node 24, Python 3.12, pytest 8.4.2 and a 180-second test and suite timeout. The [initial inputs](https://github.com/JayadityaVetsa/PatchProof/tree/67d982733d73510a15196e24cad36a65369a2421/benchmarks/community) and [retry inputs](https://github.com/JayadityaVetsa/PatchProof/tree/b65c629a1da862c843a2cd6477c3fd74e15ec414/benchmarks/community) pin source revisions. Environment and dependencies can drift. Compact reports keep test IDs, statuses, exit codes and suite outcomes without raw process logs.

[Initial data](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community-first.json) · [Retry data](https://github.com/JayadityaVetsa/PatchProof/blob/main/benchmarks/community-retries.json) · [29 earlier fixes](/benchmarks/)
