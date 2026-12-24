# Did the AI-written test catch the bug?

An agent fixes a checkout bug. Discounts can no longer push the balance below zero. The agent adds two tests, CI passes, and the pull request looks ready.

```js
test("regular discount", () => expect(balance(10, 4)).toBe(6));
test("oversized discount", () => expect(balance(10, 15)).toBe(0));
```

The original implementation returned `subtotal - discount`. The new one returns `Math.max(0, subtotal - discount)`. Only one of these tests would have stopped the original bug.

| Changed test       | Original code | Fixed code | Verdict      |
| ------------------ | ------------- | ---------- | ------------ |
| Regular discount   | 6             | 6          | `not_proven` |
| Oversized discount | −5            | 0          | `proven`     |

This is a teaching example. [Open the interactive demo](/patchproof-demo.html) and filter to **Not proven**. A test can protect valid behavior while adding no evidence for this particular fix.

## Try a real review

Use a clean, trusted feature branch with the fix and tests committed. Make sure main or origin/main is available. Run the following commands separately.

```sh
npx @jayadityavetsa/patchproof@0.1.1 inspect --head HEAD
npx @jayadityavetsa/patchproof@0.1.1 check --head HEAD --format json --output ../proof.json
npx @jayadityavetsa/patchproof@0.1.1 report ../proof.json --output ../proof.html
```

Use fresh output paths. Verify the selected revisions, setup commands and target IDs before approving execution. Worktrees isolate Git state. Setup and tests run with your permissions. Use disposable runners without secrets for unfamiliar code. A nonzero exit can still leave a useful report. If setup failed, check that a new JSON file actually exists.

## Give your agent a specific review task

Paste this into Claude Code, Codex or Cursor with the repository open.

> Inspect the committed fix with PatchProof. Show the selected test IDs, scope, base revision and commands. Wait for my approval before running setup or tests. After the check, quote the failing base assertion, head outcome, both clean suite outcomes and exact aggregate. Explain whether the assertion describes the reported bug. If the result is inconclusive, identify the missing evidence. Leave the tests unchanged.

Inspect the assertion yourself. A test can fail for an unrelated reason. A file-level result only identifies a file. If the agent changed both a test helper and the code under test, review what was copied onto the base revision.

[See a real timer bug](/benchmarks/timer) · [Install the PR workflow](/github-action/) · [Review the evidence rules](/selection/)
