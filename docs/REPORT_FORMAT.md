# Check reports

`patchproof check --format json --output proof.json` writes the schema v1 automation contract for a completed comparison. `patchproof inspect` emits a different planning object. The offline viewer accepts check results only.

## Data model

| Field                           | What it records                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion` and `tool`      | Schema 1 and PatchProof version                                                                                      |
| `repository`                    | Redacted root, project path, resolved commit IDs, dirty override                                                     |
| `execution`                     | Adapter, consent mode, start time and elapsed milliseconds                                                           |
| `tests[]`                       | Stable ID, display name, file, granularity, selection ranges, verdict, diagnostics and available base/head processes |
| `suite`                         | Clean suite status, diagnostics and available processes                                                              |
| `aggregate`                     | Overall status after suite precedence                                                                                |
| `diagnostics` and `limitations` | Run-level warnings and scope                                                                                         |

A process records its command, role, start, duration, exit code, signal, normalized outcome, captured output and truncation flag. Review redacted output before sharing. A missing process means evidence was unavailable.

Native targeted pytest runs with complete parameter call evidence may include an optional `pytestCases` field on each base/head process. It contains `total` and up to the first 20 `outcomes` (`pass`, `assertion`, `exception`, `other`) in execution order. Labels such as Case 1 are revision-local ordinals, not identities matched between revisions. The summary contains no raw parameter IDs, exception messages or logs; existing captured runner output can still contain sensitive data. The full suite is reported separately. Missing, malformed, interrupted, truncated or non-call error evidence does not produce a parameter summary. These observations are diagnostic; the verdict rules are unchanged.

## Consume a report

```sh
patchproof report proof.json --output proof.html
```

The [runtime schema](https://github.com/JayadityaVetsa/PatchProof/blob/main/packages/reporters/src/schema.ts) validates required fields, enums and types. Readers ignore additional fields in v1. The viewer renders the recorded verdict, not an independent execution. An invalid or unsupported report exits 2.

## Interpret the evidence

- `PP_UNVERIFIED_TARGET` points to missing or unreliable execution evidence.
- `PP_TARGET_MISMATCH` means the executed identifiers differed across revisions.
- `PP_TARGET_FILE` indicates a file-level fallback. `PP_CUSTOM_TARGET` flags a trusted command. `PP_TARGET_UNSCOPED` blocks commands that omit both target placeholders.
- `PP_REASON_MATCH` means an expected type and message matched. Partial matches and mismatches give `not_proven`. Ambiguous, unavailable or truncated reasons give `inconclusive`.
- `PP_HEAD_SUITE_REGRESSION` takes precedence over a proven target. `PP_SUITE_PRE_EXISTING_FAILURE` means both suites failed, possibly for different reasons.
- `PP_CLEANUP_INCOMPLETE` requests manual review of temporary worktrees.

See [statuses](statuses/index.md) and [CLI exits](cli/index.md).
