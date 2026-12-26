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

`tests.expectedFailures` is optional. For assertions, use the discovered test ID shown by `patchproof inspect`. A configured rule requires the exact case-sensitive type and message on base and a passing head run.

`contains` is diagnostic-only: a substring match produces `not_proven`, never `proven`. Missing, ambiguous, or truncated reason evidence is `inconclusive`. Captured output can contain failure text. Rules for undiscovered functions fail before commands execute. Parameter IDs are checked at runtime.

### Expected pytest exceptions

When a bug raises an exception before the assertion runs, review the traceback first. With the built-in pytest runner you can specify the expected exception for each failing node. Copy the complete ID from pytest's output, including any parameter suffix.

```yaml
version: 1
adapter: python
tests:
  expectedFailures:
    "tests/test_lookup.py::test_search[Canda-CA]":
      type: LookupError
      message: "canda"
    "tests/test_lookup.py::test_search[United State of America-US]":
      type: LookupError
      message: "united state of america"
```

For a nonparameterized test, use the function ID without brackets. Use the built-in exception name or the fully qualified name of a custom class. The message is Python's `str(exception)`. Every failing case must match exactly, every configured case must fail as expected, and the same cases must all pass on head. Passing siblings need no rule. A different case, type or message gives `not_proven`. An unconfigured exception stays `inconclusive`.

These rules apply only to test calls. Collection, fixture, import and OS errors, mixed assertion and exception failures, skipped cases, incomplete evidence and changed case sets cannot earn proof. Custom commands and file-level targets cannot prove exceptions. A separate guard test passing on both revisions still contributes `not_proven` to the aggregate.
