# What happens when a test never reaches its assertion?

Type `Canda` into pycountry's fuzzy search. The original code raises `LookupError`. The proposed fix returns Canada. A test that compares the result with Canada fails on the old code before Python can even evaluate the comparison.

We replayed the first implementation commit from [pycountry PR #311](https://github.com/pycountry/pycountry/pull/311), which addresses the missing-letter example in [issue #34](https://github.com/pycountry/pycountry/issues/34). This is a contributor-run experiment, independent of pycountry's own CI.

## What changed

The new code tries removing one character from a country name only if ordinary search found nothing. The test has two inputs. PatchProof runs both against the [original code](https://github.com/pycountry/pycountry/commit/4c6a69927a25326a69bf753671fb571bb437cd7d) and the [proposed fix](https://github.com/JayadityaVetsa/pycountry/commit/df176c67783039c55aded555071c79c77f2d6a94).

| Input                     | New test on old code                   | Same test on fixed code    |
| ------------------------- | -------------------------------------- | -------------------------- |
| `Canda`                   | `LookupError: canda`                   | Returned Canada            |
| `United State of America` | `LookupError: united state of america` | Returned the United States |

**Focused verdict: `proven`.** Both exceptions matched their declared pytest case IDs, types and messages. Both cases passed after the fix. Without those rules PatchProof leaves the exceptions inconclusive. An unrelated exception could otherwise look like a successful regression test.

**All changed tests: `not_proven`.** A separate guard checks that `Sain` keeps its existing matches and that two missing letters still produce an error. It passed on both revisions. That protects existing behavior, but it cannot distinguish the old code from the fix. PatchProof keeps the individual proof and uses the more conservative result for the full selection.

The original suites were healthy on both revisions, with 54 tests passing before and 57 after. The two failures appeared only when PatchProof copied the new tests onto the old code.

## Replay the comparison

Use a disposable environment without secrets. Review the two commits and setup commands before running third-party code. The recorded replay used Windows and Python 3.11.15. The commands below use Bash, Node 22 or 24, Git and Python with pip and venv. They pin the source and CLI, but dependency versions can change.

```bash
git clone https://github.com/JayadityaVetsa/pycountry.git pycountry-replay
cd pycountry-replay
git checkout --detach df176c67783039c55aded555071c79c77f2d6a94
```

Save this as `../pycountry.yml` outside the checkout. The two messages are lowercase because the search normalizes the query before raising the exception.

```yaml
version: 1
adapter: python
tests:
  include: ["src/pycountry/tests/test_*.py"]
  expectedFailures:
    "src/pycountry/tests/test_general.py::test_country_fuzzy_search_missing_letter[United State of America-US]":
      type: LookupError
      message: "united state of america"
    "src/pycountry/tests/test_general.py::test_country_fuzzy_search_missing_letter[Canda-CA]":
      type: LookupError
      message: "canda"
execution:
  setup: [python, -m, pip, install, -e, ".", pytest, pytest-cov]
  suite: [python, -m, pytest, -q]
```

Disable the project-wide coverage threshold for this replay so a single test can run independently. Inspect the plan before approving execution.

```bash
export PYTEST_ADDOPTS=--no-cov
target='src/pycountry/tests/test_general.py::test_country_fuzzy_search_missing_letter'
pp() { npx @jayadityavetsa/patchproof@0.1.4 "$@"; }
pp inspect --base HEAD~1 --head HEAD --config ../pycountry.yml --test "$target"
pp check --base HEAD~1 --head HEAD --config ../pycountry.yml --test "$target" --format json --output ../typos.json
pp report ../typos.json --output ../typos.html
```

Open `../typos.html` and compare the base exception messages with the passing head calls. To include the guard, run the following commands separately. The check should exit with code 1 and still write a report. Use fresh output paths on subsequent runs.

```bash
pp check --base HEAD~1 --head HEAD --config ../pycountry.yml --format json --output ../all.json
pp report ../all.json --output ../all.html
```

For a negative control, change the configured message `canda` to `canada` and repeat the focused check with a new output path. The message mismatch should prevent proof.
