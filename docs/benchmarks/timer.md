# The timer that printed 1000.00ms

What should a timer display for `0.9999996` seconds? IceCream's timer chose milliseconds, rounded the value, and showed `1000.00ms`. The [upstream fix](https://github.com/gruns/icecream/commit/0a50c2123d991da0076205beba014732f600fd12) rounds before choosing the unit. The same input now displays `1.00s`.

A reviewer can check the new formatting in isolation. The harder question is whether the added test would have caught this exact bug.

## One assertion, two revisions

PatchProof 0.1.1 selected `TestIceCream.test_timer_format_duration_rounds_up_into_next_unit` in `tests/test_icecream.py`. We ran each revision's clean suite and replayed the changed test against both versions.

| Run                         | Observed result                          |
| --------------------------- | ---------------------------------------- |
| Original suite on `05af3e9` | Passed                                   |
| New test on `05af3e9`       | `AssertionError: '1000.00ms' != '1.00s'` |
| New test on `0a50c21`       | Passed                                   |
| Updated suite on `0a50c21`  | Passed                                   |

Both clean builds were green. The new assertion exposed the difference. PatchProof classified the individual test and aggregate as `proven`. That is evidence for this rounding boundary. Other durations still need their own tests.

## Why we kept the inconclusive cases

In [Flask’s IPv6 fix](https://github.com/pallets/flask/commit/7203feabf723edae0286ae5dc64fec8ac4c91735), the original parser raised a `ValueError` while handling a port. An unexpected exception can also indicate a setup or runtime problem. PatchProof kept this case inconclusive even though both clean suites passed. A reviewer can still use that evidence.

## Reproduce the timer check

From a PatchProof checkout with Git, Node 22.18+ or 24.11+, Corepack and Python 3.12, inspect the test selection first.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
node scripts/run-benchmark.mjs --case icecream-0a50c21 --mode inspect
```

For execution, use a fresh disposable runner without credentials. Check mode automatically approves installation and execution of upstream code.

```sh
node scripts/run-benchmark.mjs --case icecream-0a50c21 --mode check
```

Compare `artifacts/benchmark/icecream-0a50c21.check.json` with the [recorded results](/benchmarks/community). Dependency versions can change. These independent replays imply no upstream adoption or endorsement.

[Suggest another test](https://github.com/JayadityaVetsa/PatchProof/issues/new?template=benchmark.yml) · [Original run](https://github.com/JayadityaVetsa/PatchProof/actions/runs/51682855106)
