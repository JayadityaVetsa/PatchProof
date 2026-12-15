# Configuration

PatchProof will read `.patchproof.yml` from the repository root unless `--config` is supplied.

## Version 1 shape

```yaml
version: 1

base: main
adapter: javascript

execution:
  approved: false
  setup: pnpm install --frozen-lockfile
  timeoutSeconds: 120
  suiteTimeoutSeconds: 900
  keepWorktrees: false

tests:
  include:
    - "**/*.test.ts"
  exclude:
    - "**/generated/**"
  support:
    - "test/helpers/**"
  expectedFailures:
    "tests/value.test.ts::rejects negative values":
      type: AssertionError
      message: "negative values must be rejected"
      contains: "negative values"

report:
  format: text
  output: null
```

Python example:

```yaml
version: 1
adapter: python
execution:
  setup: python -m pip install -e ".[test]"
```

## Precedence

Highest to lowest:

1. CLI arguments.
2. Environment variables explicitly documented by PatchProof.
3. `.patchproof.yml`.
4. Adapter defaults.

Security-sensitive defaults are not weakened by ambiguous detection.

## Validation

- Unknown top-level keys are errors in v1.
- `version` is required and must equal `1`.
- Adapter must be supported or omitted for detection.
- Commands must be non-empty.
- Timeouts must be positive and bounded.
- Paths are repository-relative and cannot escape the repository.
- Placeholders must be from the documented set.
- Invalid configuration fails before consent or command execution.
- Expected-failure rules must use exact discovered test IDs and bounded, non-redacted text.

## Expected failure reasons

The comparison uses the reason extracted by the adapter. For JavaScript, `message` is the first nonempty line of the selected runner diagnostic, with a recognized error-type prefix removed. For pytest, it is the message on an `AssertionError:` diagnostic line. Multi-line stack traces are outside this comparison.

Reason rules are optional. A configured test becomes `proven` only when its base-side assertion type and message match exactly and the head passes. A `contains` hit is diagnostic-only and returns `not_proven`; unavailable, ambiguous, or truncated evidence is `inconclusive`. Captured runner output can include assertion text. Review the report before sharing.

## Command placeholders

- `{test_id}` — adapter-normalized test identifier.
- `{test_file}` — repository-relative test file.
- `{worktree}` — managed worktree root, when needed.

Values are passed safely as arguments where possible. PatchProof must not substitute untrusted values into shell source without robust platform-aware handling.

Argument arrays are recommended. String commands are trusted shell configuration and are displayed before local execution consent.

## Changed-test detection

Adapters combine Git diff information with include/exclude patterns. Added and materially changed test cases are eligible. Deleted-only tests are reported but cannot be proven. Support paths explicitly identify helpers that may be transplanted; production paths must never be included.

## Future compatibility

The version field permits schema evolution. V1 rejects newer versions with an upgrade message instead of guessing.
