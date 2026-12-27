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

### Controlled pytest replays

When unrelated bugs raise the same exception, add `source` to pin the innermost traceback frame to a Python file and line on the base revision. Use a path relative to the project working directory. A moved line requires review.

The optional `jsonschemaReplay` check is specific to the historical mixed-type failure in `jsonschema._utils.extras_msg`. For example, the first array case in `benchmarks/controlled-replays.json` uses this configuration.

```yaml
version: 1
adapter: python
tests:
  expectedFailures:
    "jsonschema/tests/test_validators.py::TestValidationErrorMessages::test_heterogeneous_additionalItems_with_Items":
      type: TypeError
      message: "'<' not supported between instances of 'int' and 'str'"
      source: "jsonschema/_utils.py:94"
      jsonschemaReplay:
        validator: Draft7Validator
        keyword: additionalItems
        schema: "{'items': [{}], 'additionalItems': False}"
        instance: "['foo', 'bar', 37]"
        validInstance: "['foo']"
```

Use small public Python literals (up to 512 characters each). Python literals preserve non-string keys such as integer `37`. Keep dictionary order consistent. The built-in pytest runner supports `Draft7Validator` and `Draft202012Validator` here. It checks the failing call's validator, schema and instance, replays the input independently, and checks that the fixed test passes and yields exactly one validation error for the specified keyword. The valid input must produce no errors on either revision.

A missing or mismatched control leaves the test `inconclusive`. This also applies if the runner cannot observe the fixed validation call, for example when another profiler is active. A verified test does not override an inconclusive suite.

### Exact messages and full-suite checks (unreleased)

If a fix changes validation text, add `expectedMessage` under `jsonschemaReplay`. For the array example above, set it to `"Additional items are not allowed ('bar', 37 were unexpected)"`. The test's validation error and the independent replay must both match exactly. This catches a keyword-only assertion that accepts the wrong text. The outer `message` still describes the exception on the broken revision.

The development version also supports Draft 3, 4, 6 and 2019-09 validators. For an existing suite that fails on the **same historical mixed-type error**, use `tests.expectedSuiteFailures`. See [the five draft-specific rules](https://github.com/JayadityaVetsa/PatchProof/blob/a7ef7ba/benchmarks/suite-replays.json). Each entry needs the exact pytest ID, `TypeError`, base message, source line and a complete `jsonschemaReplay`. The built-in runner executes the entire suite on both revisions.

- Every declared case must fail for the recorded reason on base and meet its validation checks on head.
- An extra failure, missing control, skipped control, failed fixture or missing base case on head prevents an improved verdict.
- Ordinary unrelated skips are allowed. Every case executed on the base must run and pass on the head. New tests on the head must also pass.

A suite can then be marked `improved`. Targeted tests still determine whether the fix earns proof. Custom suite commands cannot use this feature.
