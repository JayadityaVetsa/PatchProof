# Changelog

## [Unreleased]

- Show bounded, revision-local parameter call outcomes for native pytest targets without changing proof verdicts.

## [0.1.7] - 2026-12-29

- Print the tests that match the current HTML report filters and search. Include the matching count and full test IDs, and let long expanded evidence flow across pages.
- Pin the installer and GitHub Action examples to the rebuilt 0.1.7 Action.
- Clarify how contributors can use AI assistance and what they must personally verify.

## [0.1.6] - 2026-12-27

- Add exact fixed-message checks and full-suite replay controls for the historical jsonschema failure.
- Recognize missing exceptions from pytest's own RaisesExc context manager. Keep unrelated pytest failures and mixed suite errors inconclusive.
- Diagnose missing test data, generator collection errors, property-test health checks and queue timeouts.

## [0.1.5] - 2026-12-27

- Check an expected pytest exception against the base source line and optionally replay jsonschema validation with a valid control on both revisions.

## [0.1.4] - 2026-12-26

- Verify expected pytest call exceptions against the exact node ID, exception type and message. Unconfigured exceptions stay inconclusive.
- Distinguish `test_exception` from infrastructure failures in reports. Update older report readers before opening new reports.
- Pin generated workflows to the updated Action and add a [reproducible pycountry case study](docs/benchmarks/pycountry.md).

## [0.1.3] - 2026-12-26

- Select unchanged tests by project-relative file, glob or exact case ID with repeatable `--test` options and the Action’s multiline `tests` input.
- Upgrade the build tooling and use the named spawn export from cross-spawn 8.

## [0.1.2] - 2026-12-24

- Keep pytest temporary projects outside both checkouts so nested test runs do not inherit the parent project's pytest configuration.
- Explain common causes of inconclusive test and suite results without changing proof rules.
- Accept one-file community benchmark submissions with optional Python and pytest versions.

## [0.1.1] - 2026-12-24

- Generate a pinned pull request workflow with `patchproof init`. Review its failure policy before enabling required checks.
- Expand the historical benchmark to 29 fixes across 12 repositories, with separate archived and native pytest results.
- Publish stable versions to npm `latest` and verify a clean registry install.

## [0.1.0-alpha.4] - 2026-12-15

- Select tests and plan both runner commands from immutable commits. Resolve a unique merge base by default for PRs.
- Require runner evidence for default case targeting. File-only commands and parameterized JavaScript declarations now produce file-level IDs. Review `expectedFailures` keys with `inspect`. Selectorless commands cannot prove targets.
- Add `demo` and `report` for standalone HTML, plus a local Vitest benchmark.
- Improve cancellation, report redaction, temporary package handling and CLI error codes. Use argument arrays when placeholders contain shell-sensitive characters.

## [0.1.0-alpha.2] - 2026-06-20

- Added the searchable GitHub Pages documentation site, public schema, `llms.txt`, citation metadata, and AI-agent guidance.
- Added a ten-repository historical benchmark manifest and reproducible harness.
- Added structured Jest/Vitest output normalization and clearer identical-revision/setup failures.
- Upgraded GitHub Action and test dependencies and generalized OIDC release automation.

All notable changes will be documented here.

The project intends to follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [0.1.0-alpha.3] - 2026-06-21

### Fixed

- Python checks now reject unrelated active/private virtual environments, locate a usable system
  interpreter, create isolated base/head environments for explicit commands, and expose
  `PATCHPROOF_PYTHON` for deterministic interpreter selection.
- Python setup arrays now resolve `python`, `pip`, and `pytest` to the absolute worktree
  interpreter on Windows instead of relying on child `PATH` resolution.
- pytest receives a private temporary directory per worktree, preventing stale-user and concurrent
  runner collisions.

## [Unreleased]

No unreleased changes.

## [0.1.0-alpha.1] - 2026-06-19

### Added

- The `patchproof check` CLI with consent, configuration, stable exits, and text, Markdown, and JSON reports.
- Vitest, Jest, and pytest adapters.
- Temporary Git worktree orchestration and conservative proof classification.
- A bundled Node 24 GitHub Action, cross-platform CI, tests, and release packaging.
- Source-span changed-test selection and the non-executing `patchproof inspect` command.
- Privacy-safe reports with stable path placeholders and secret-value redaction.
- Scoped package metadata for `@jayadityavetsa/patchproof`.
- CodeQL, dependency review, Dependabot, immutable Action pins, SBOM, checksums, and release gates.
