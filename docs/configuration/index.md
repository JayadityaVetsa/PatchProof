# Configuration

PatchProof reads `.patchproof.yml` from the repository root.

```yaml
version: 1
adapter: python
projectRoot: .

execution:
  setup: [python, -m, pip, install, -e, ".[dev]"]
  timeoutSeconds: 120
  suiteTimeoutSeconds: 900

tests:
  include: ["tests/**/test_*.py"]
  exclude: ["tests/generated/**"]
  support: ["tests/helpers/**"]
  expectedFailures:
    "tests/test_orders.py::test_rejects_negative_quantity":
      type: AssertionError
      message: "negative quantity was accepted"
      contains: "negative quantity"

report:
  format: text
  output: null
```

Argument arrays are preferred. String commands are trusted shell commands and are displayed before local consent.

Placeholders:

- `{test_id}`: adapter-normalized test identifier.
- `{test_file}`: repository-relative test file.
- `{worktree}`: managed worktree root.

Unknown keys are errors. Paths cannot escape the repository. Use the published [JSON Schema](/patchproof.schema.json) for editor validation.

## Reason-sensitive proof

The comparison uses the reason extracted by the adapter. For JavaScript, `message` is the first nonempty line of the selected runner diagnostic, with a recognized error-type prefix removed. For pytest, it is the message on an `AssertionError:` diagnostic line. Multi-line stack traces are outside this comparison.

`tests.expectedFailures` is optional and keyed by the exact discovered test ID shown by `patchproof inspect`. When configured, `proven` requires an exactly attributed base assertion with the configured case-sensitive `type` and `message`, followed by a passing head run.

`contains` is diagnostic-only: a substring match produces `not_proven`, never `proven`. Missing, ambiguous, or truncated reason evidence is `inconclusive`. Reason diagnostics contain codes. Captured process output can still contain the assertion text. Rules for undiscovered tests fail before commands execute. Tests without rules keep the category-only behavior.
