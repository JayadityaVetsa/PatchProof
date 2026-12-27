# Matched benchmark runs

The [candidate run](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52135593180) used [a7ef7ba](https://github.com/JayadityaVetsa/PatchProof/commit/a7ef7ba5df72ef4e7e184ac9a7b42c0e2a5d4f49) for all 59 fixes. This is development code. The 30-case baseline is the [controlled replay run](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52031455427) used to prepare 0.1.5. The earlier cohort uses two runs of the released tag, [10 original cases](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52041941020) and [19 additional pytest cases](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52135356834).

The comparison checks repository URLs, full upstream revisions and selected IDs. A target is a discovered test or group of pytest parameters. Suite outcomes are shown in base → head order. A missing report means the runner never returned a usable verdict. All rows remain in the denominator.

We changed both the runner and case-specific environments. The comparison measures their combined effect on these examples. It does not estimate a false-positive rate or predict performance on new projects. Public runners, timing and unpinned transitive dependencies can change between runs.

The community cohort went from 8 to 3 inconclusive fixes and from 42 to 52 proven targets out of the same 60. Four fixes moved to proven and one to not proven. All 29 earlier outcomes were unchanged, including the missing Vite report.

### What resolved the uncertain results

- **Babel** built CLDR 49 using its pinned upstream importer before running either suite. Both targeted assertions reproduced.
- **Referencing** used the exact suite submodule revision and installed the missing subtest and schema dependencies. The empty pointer reached the expected source line on base.
- **jsonschema** required evidence from all five draft-specific failures as well as the nine selected tests. The [first suite probe](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52041373623) lost traceback locals cleared by unittest. The new probe records the live validator frame and checks that exact frame against the exception. The suite is marked improved only when every executed base case also passes on head.
- **Filelock** ran the complete suites for over seven minutes each. We accepted an unmet exception assertion only from the real pytest RaisesExc exit frame. An ordinary pytest failure containing identical text was rejected.
- **cattrs** needed a longer timeout, the TOML writer and versions from the upstream lockfile. Two targets reproduced the serialization failure, while a third passed on both versions. We retained the third target and reported the fix as not proven.

The fixed-message control suggested by [Srinath](https://github.com/python-jsonschema/jsonschema/discussions/1622) exercises an incorrect error message with a correct keyword. All four keyword-only tests passed on the altered fixed version. None passed the stricter verification. Across four fixtures, all 40 negative pairs stayed unverified. This is a targeted control set, not a universal guarantee.

### Why uncertainty remains

- **JMESPath** ran all 895 generated compliance tests. Separate property tests rejected excessive filtering. We kept those health checks enabled. An [earlier attempt](https://github.com/JayadityaVetsa/PatchProof/actions/runs/52040627734) on Python 3.11 had hundreds of failures. We did not count its apparent success and added a guard against mixed runtime errors and assertions.
- **pyparsing** still has unrelated bibliography and diagram failures and mixed assertion and exception outcomes within one parameterized target.
- **watchdog** timed out waiting for a filesystem event. A queue timeout alone cannot establish which event was missed or why.

## Community (30)

Baseline recorded 8 inconclusive, 1 no_tests, 4 not_proven, 17 proven.

Candidate recorded 3 inconclusive, 1 no_tests, 5 not_proven, 21 proven.

| Fix                     | Baseline     | Candidate    | Proven targets | Candidate suites                                | Same targets |
| ----------------------- | ------------ | ------------ | -------------- | ----------------------------------------------- | ------------ |
| anyio-ba743cf           | proven       | proven       | 6/6 → 6/6      | pass → pass                                     | yes          |
| attrs-35eb9d1           | not_proven   | not_proven   | 1/2 → 1/2      | pass → pass                                     | yes          |
| babel-fcead2c           | inconclusive | proven       | 0/2 → 2/2      | pass → pass                                     | yes          |
| boltons-2873144         | proven       | proven       | 3/3 → 3/3      | pass → pass                                     | yes          |
| build-3596ade           | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| cattrs-354a141          | inconclusive | not_proven   | 0/3 → 2/3      | pass → pass                                     | yes          |
| dateutil-d23ff76        | proven       | proven       | 1/1 → 1/1      | assertion_failure → assertion_failure           | yes          |
| filelock-5249496        | inconclusive | proven       | 0/3 → 3/3      | pass → pass                                     | yes          |
| flask-7203fea           | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| httpcore-10a6582        | proven       | proven       | 2/2 → 2/2      | pass → pass                                     | yes          |
| icecream-0a50c21        | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| inflect-fe40350         | not_proven   | not_proven   | 1/2 → 1/2      | pass → pass                                     | yes          |
| jinja-66587ce           | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| jmespath-py-4a521f8     | inconclusive | inconclusive | 0/1 → 1/1      | infrastructure_failure → infrastructure_failure | yes          |
| jsonschema-8cff13d      | inconclusive | proven       | 9/9 → 9/9      | test_exception → pass                           | yes          |
| marshmallow-5761bea     | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| outcome-85502c5         | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| packaging-1751710       | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| pdfplumber-e15ed98      | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| platformdirs-0b4de5f    | not_proven   | not_proven   | 1/2 → 1/2      | pass → pass                                     | yes          |
| pluggy-4d6b10d          | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| pyflakes-d5e0b3d        | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| pyparsing-d979037       | inconclusive | inconclusive | 0/2 → 1/2      | infrastructure_failure → infrastructure_failure | yes          |
| pyproject-hooks-f71a8f5 | proven       | proven       | 1/1 → 1/1      | assertion_failure → assertion_failure           | yes          |
| pytest-xdist-826abc7    | proven       | proven       | 4/4 → 4/4      | pass → pass                                     | yes          |
| python-dotenv-bad5771   | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| referencing-1357a73     | inconclusive | proven       | 0/1 → 1/1      | pass → pass                                     | yes          |
| starlette-bc83349       | not_proven   | not_proven   | 1/2 → 1/2      | assertion_failure → assertion_failure           | yes          |
| tomli-9e56735           | no_tests     | no_tests     | 0/0 → 0/0      | pass → pass                                     | yes          |
| watchdog-ca5d24b        | inconclusive | inconclusive | 1/3 → 1/3      | pass → pass                                     | yes          |

## Earlier (29)

Baseline recorded 17 inconclusive, 1 no report, 1 not_proven, 10 proven.

Candidate recorded 17 inconclusive, 1 no report, 1 not_proven, 10 proven.

| Fix                           | Baseline     | Candidate    | Proven targets | Candidate suites                                | Same targets |
| ----------------------------- | ------------ | ------------ | -------------- | ----------------------------------------------- | ------------ |
| requests-file-wrapper         | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| click-fish-completion         | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| httpx-request-timeout         | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| pydantic-generator-max-length | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| pytest-initial-conftest       | inconclusive | inconclusive | 1/1 → 1/1      | infrastructure_failure → infrastructure_failure | yes          |
| axios-http-adapter-error      | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| zod-default-map-set-clone     | inconclusive | inconclusive | 0/1 → 0/1      | pass → pass                                     | yes          |
| date-fns-chinese-month        | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| vite-null-export-glob         | no report    | no report    | 0/0 → 0/0      | —                                               | review       |
| vitest-inline-diff-config     | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| more-relative-seek            | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| more-range-hash               | inconclusive | inconclusive | 0/1 → 0/1      | pass → pass                                     | yes          |
| more-even-chunks              | inconclusive | inconclusive | 0/1 → 0/1      | pass → pass                                     | yes          |
| more-replace-padding          | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| more-unique-key               | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| more-bucket-validator         | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| more-falsy-exception          | inconclusive | inconclusive | 0/1 → 0/1      | pass → pass                                     | yes          |
| more-zero-cache               | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| more-stable-minmax            | proven       | proven       | 2/2 → 2/2      | pass → pass                                     | yes          |
| more-negative-slice           | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| more-empty-interleave         | inconclusive | inconclusive | 0/1 → 0/1      | pass → pass                                     | yes          |
| werkzeug-external-url         | not_proven   | not_proven   | 1/2 → 1/2      | pass → pass                                     | yes          |
| werkzeug-float-notation       | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| werkzeug-bearer-space         | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| werkzeug-headers              | proven       | proven       | 1/1 → 1/1      | pass → pass                                     | yes          |
| werkzeug-ipv6-scope           | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| werkzeug-slash-redirect       | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| werkzeug-type-conversion      | inconclusive | inconclusive | 0/1 → 0/1      | infrastructure_failure → infrastructure_failure | yes          |
| werkzeug-empty-upload         | inconclusive | inconclusive | 0/2 → 0/2      | infrastructure_failure → infrastructure_failure | yes          |

## Reproduce the comparison

Download the artifacts into new directories. The raw files may contain test output. Publish only the status tables after review.

```sh
gh run download 52031455427 -D artifacts/control30
gh run download 52041941020 -D artifacts/control29
gh run download 52135356834 -D artifacts/control29
gh run download 52135593180 -D artifacts/candidate59
node scripts/compare-benchmarks.mjs artifacts/control30 artifacts/control29 artifacts/candidate59
```

For a fresh run, use the **Historical benchmarks** workflow with `cohort=all` and `mode=check`. This executes third-party code. Use disposable runners without secrets.
