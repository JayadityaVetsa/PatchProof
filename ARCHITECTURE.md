# PatchProof architecture

PatchProof has two entry points and one proof engine. The CLI also renders saved evidence offline. Rendering never creates a worktree, installs dependencies or runs test commands.

```mermaid
flowchart TD
  CLI[CLI] --> Engine[Core orchestration]
  Action[GitHub Action] --> Engine
  Engine --> Git[Git snapshots and worktrees]
  Engine --> Adapters[JavaScript and Python adapters]
  Adapters --> API[Shared adapter contract]
  Engine --> Runner[Bounded process runner]
  Engine --> Rules[Classification and redaction]
  Rules --> Model[Report v1]
  Model --> Reporters[Text, Markdown and JSON]
  Model --> Viewer[Standalone HTML]
  Saved[Saved JSON] --> Validation[Runtime schema]
  Validation --> Viewer
```

## From references to evidence

1. **Plan** · [The engine](packages/core/src/engine.ts) resolves and validates a pair of immutable commits. A shared analysis path backs `inspect` and `check`. [Git](packages/git/src/index.ts) reads regular files through `ls-tree` and `cat-file` and pairs NUL-delimited diff records with zero-context hunks. Source spans refer to head. Adapter detection and manifest reads use commit snapshots. Configuration comes from the invoking checkout.
2. **Select** · The JavaScript adapter parses declarations with Babel. The Python adapter feeds committed source to an isolated interpreter for AST parsing, with a text fallback. [Target planning](packages/core/src/outcome.ts) collapses parameterized JavaScript and file-only templates to one file result. The preview names both revisions' setup, suite and targeted commands.
3. **Execute** · After local consent or CI approval, create two detached worktrees. Prepare dependencies independently. Run the clean suites in parallel before copying any test files. Copy selected regular files and explicitly configured support files from head to base. The user must ensure support globs exclude production logic.
4. **Compare** · Run each selected target on both sides. Wait for both children before cleanup. [JavaScript](packages/adapter-javascript/src/results.ts) checks reporter identity, outcomes and assertion evidence. [Python](packages/adapter-python/src/results.ts) records pytest phases in memory. Compare executed names across revisions and optionally require the expected failure reason. [Pure classification](packages/core/src/classifier.ts) gives a new suite regression priority over target results.
5. **Report and clean up** · The runner bounds each captured stream to 256,000 bytes for setup and targets and 4,000,000 bytes for suites. Truncated test evidence cannot prove a target. [Privacy filtering](packages/core/src/privacy.ts) processes public evidence. Temporary worktrees are removed unless retention is explicit. A cleanup warning preserves the original result.

## Boundaries

- `inspect` can invoke Git and a Python parser. It skips project setup and tests.
- `check` runs code with the caller's privileges. Worktrees and Python environments isolate state, with no operating-system containment. Use a disposable runner for untrusted patches.
- The Action reads PR SHAs, computes their unique merge base by default and writes a summary and a private temporary report. Explicit base inputs still require ancestry. Artifact upload is optional.
- Built-in evidence depends on honest runner output. Custom commands control their selectors and output. For unstructured commands, PatchProof cannot independently authenticate test identity.
- Version 1 JSON is the interchange format. The HTML viewer validates shape and escapes data before rendering. It displays saved results without recomputing their truth.

See [the report contract](docs/REPORT_FORMAT.md), [security policy](SECURITY.md) and [contributor guide](CONTRIBUTING.md).
