# How PatchProof chooses tests

PatchProof does not map production files to tests or guess what bug is being fixed. It starts from changed test files in the Git diff.

1. Resolve immutable base and head commits.
2. Compute added and modified line ranges.
3. Parse pytest, Jest, or Vitest declarations.
4. Compare each changed range with the test's complete source span.
5. Select overlapping cases.
6. Fall back visibly to file-level targeting when syntax is dynamic or ambiguous.

```text
test("rejects zero volume", () => {   line 18 ┐
  const queue = createQueue();                 │ complete source span
  expect(() => queue.add(0)).toThrow(); line 20│ changed line
});                                    line 21 ┘
```

The result records:

- Changed ranges.
- Test source span.
- Selection reason.
- Case-level or file-level granularity.
- Fallback reason, when present.

Added tests are selected directly. Deleted tests are reported but cannot be evaluated. Explicit `tests.support` files may be transplanted with tests; keep production logic outside the support patterns.

## Revision and identity checks

Project manifests and changed test sources come from the selected Git objects. The configuration file comes from the checkout where you invoke PatchProof. With `--allow-dirty`, uncommitted test edits remain outside the comparison.

- Jest and Vitest use an anchored, escaped pattern over literal suite and test names. JSON results must identify the right file and a single matching executed case. An unrelated failure or a zero-test success cannot satisfy that case.
- Parameterized JavaScript declarations use a file-level result. Multiple cases in one file do not produce independent proofs when the configured template only names the file.
- Default pytest targeting records call-phase assertions, exceptions, fixture errors and executed node IDs. Parameterized comparisons require the same executed IDs on both revisions. A test exception needs an [exact rule for each failing case](/configuration/#expected-pytest-exceptions) before it can earn proof.
- A custom command without either target placeholder yields inconclusive evidence. Custom commands with unstructured output rely on the command author to honor the selector and exit code. Prefer the default runners for stronger checks.
