import { verifiedReplays, pytestNames, pytestCaseSummary } from "@patchproof/adapter-python";
import { performance } from "node:perf_hooks";
import { mkdir } from "node:fs/promises";
import { explainRun } from "./diagnose.js";
import { resolve } from "node:path";
import type {
  AdapterContext,
  CommandSpec,
  Diagnostic,
  DiscoveredTest,
  ExpectedFailureRule,
  InspectionResult,
  InspectionCommands,
  RepositorySnapshot,
  NormalizedOutcome,
  PatchProofAdapter,
  PatchProofReport,
  ProcessEvidence,
  RawProcessResult,
  SuiteEvidence,
  TestEvidence,
  WorktreeContext,
} from "@patchproof/adapter-api";
import { TOOL_NAME, TOOL_VERSION } from "@patchproof/adapter-api";
import { JavaScriptAdapter } from "@patchproof/adapter-javascript";
import { PythonAdapter } from "@patchproof/adapter-python";
import {
  computeDiff,
  createWorktrees,
  isAncestor,
  isDirty,
  mergeBase,
  resolveRevision,
  snapshotAtRevision,
  transplantFiles,
} from "@patchproof/git";
import { selectTests } from "./selection.js";
import { groupFailureRules, verifyTargets, matchPytestExceptions } from "./outcome.js";
import { runCommand, normalizeGeneric } from "@patchproof/process";
import {
  aggregateStatus,
  classifyExpectedFailure,
  classifyTest,
  compareSuites,
} from "./classifier.js";
import type { PatchProofConfig } from "./config.js";
import {
  redactText,
  sanitizeReport,
  sanitizeInspection,
  secretEnvironmentValues,
} from "./privacy.js";

const adapters: readonly PatchProofAdapter[] = [new JavaScriptAdapter(), new PythonAdapter()];

export interface EngineOptions {
  readonly repositoryRoot: string;
  readonly config: PatchProofConfig;
  readonly allowDirty: boolean;
  readonly selectors?: readonly string[] | undefined;
  readonly consent: "interactive" | "flag" | "configuration" | "ci";
  readonly signal?: AbortSignal | undefined;
  readonly onProgress?: ((message: string) => void) | undefined;
}

export interface ExecutionPreview {
  readonly repositoryRoot: string;
  readonly baseSha: string;
  readonly headSha: string;
  readonly adapter: string;
  readonly projectRoot: string;
  readonly commands: readonly string[];
}

export interface PreparedRun {
  readonly preview: ExecutionPreview;
  execute(): Promise<PatchProofReport>;
}

async function chooseAdapter(
  root: string,
  configured: PatchProofConfig["adapter"],
  projectRoot: string,
  snapshot: RepositorySnapshot,
): Promise<{ adapter: PatchProofAdapter; projectRoot: string }> {
  if (configured) {
    const adapter = adapters.find((candidate) => candidate.name === configured)!;
    const detection = await adapter.detect(root, snapshot);
    if (
      projectRoot === "." &&
      detection.projectRoots.length > 1 &&
      !detection.projectRoots.includes(".")
    ) {
      throw new Error(
        `Multiple ${configured} projects were detected (${detection.projectRoots.join(", ")}). Configure projectRoot.`,
      );
    }
    return {
      adapter,
      projectRoot:
        projectRoot === "." &&
        detection.projectRoots.length === 1 &&
        !detection.projectRoots.includes(".")
          ? detection.projectRoots[0]!
          : projectRoot,
    };
  }
  const detections = await Promise.all(
    adapters.map(async (adapter) => ({ adapter, result: await adapter.detect(root, snapshot) })),
  );
  const candidates = detections.filter((item) => item.result.confidence === "high");
  if (candidates.length !== 1) {
    throw new Error(
      candidates.length
        ? `Multiple adapters match (${candidates.map((item) => item.adapter.name).join(", ")}). Pass --adapter.`
        : "No supported Vitest, Jest, or pytest project was detected. Pass --adapter and explicit commands.",
    );
  }
  const selected = candidates[0]!;
  if (
    projectRoot === "." &&
    selected.result.projectRoots.length > 1 &&
    !selected.result.projectRoots.includes(".")
  ) {
    throw new Error(
      `Multiple projects were detected (${selected.result.projectRoots.join(", ")}). Configure projectRoot.`,
    );
  }
  return {
    adapter: selected.adapter,
    projectRoot:
      projectRoot === "." &&
      selected.result.projectRoots.length === 1 &&
      !selected.result.projectRoots.includes(".")
        ? selected.result.projectRoots[0]!
        : projectRoot,
  };
}

function adapterContext(
  repositoryRoot: string,
  projectRoot: string,
  config: PatchProofConfig,
): AdapterContext {
  return {
    repositoryRoot,
    projectRoot,
    configuration: {
      ...(config.execution.setup ? { setup: config.execution.setup } : {}),
      ...(config.execution.targetedTest ? { targetedTest: config.execution.targetedTest } : {}),
      ...(config.execution.suite ? { suite: config.execution.suite } : {}),
      ...(Object.keys(config.tests.expectedSuiteFailures ?? {}).length
        ? { expectedSuiteFailures: config.tests.expectedSuiteFailures }
        : {}),
      include: config.tests.include,
      exclude: config.tests.exclude,
      support: config.tests.support,
    },
  };
}

function worktreeContext(
  context: AdapterContext,
  worktreeRoot: string,
  role: "base" | "head",
): WorktreeContext {
  return { ...context, worktreeRoot, role };
}

export function repositoryPattern(projectRoot: string, pattern: string): string {
  if (projectRoot === "." || pattern === projectRoot || pattern.startsWith(`${projectRoot}/`)) {
    return pattern;
  }
  return `${projectRoot}/${pattern}`;
}

function evidence(
  command: CommandSpec,
  role: "base" | "head",
  startedAt: string,
  started: number,
  result: RawProcessResult & { truncated: boolean },
  outcome: NormalizedOutcome,
): ProcessEvidence {
  const publicCommand: CommandSpec = {
    ...(command.executable ? { executable: command.executable } : {}),
    ...(command.args ? { args: command.args } : {}),
    ...(command.shell ? { shell: command.shell } : {}),
    display: command.display,
  };
  return {
    command: publicCommand,
    cwdRole: role,
    startedAt,
    durationMs: Math.round(performance.now() - started),
    exitCode: result.exitCode,
    signal: result.signal,
    outcome,
    stdout: result.stdout,
    stderr: result.stderr,
    truncated: result.truncated,
  };
}

function failureDetail(process: ProcessEvidence): string {
  const output = [process.stderr.trim(), process.stdout.trim()].filter(Boolean).join("\n");
  const bounded =
    output.length > 4_000 ? `${output.slice(-4_000)}\n[earlier output omitted]` : output;
  return [
    `Command: ${process.command.display}`,
    `Exit code: ${process.exitCode ?? "none"}`,
    bounded ? `Output:\n${bounded}` : "The command produced no output.",
  ].join("\n");
}

async function execute(
  adapter: PatchProofAdapter,
  command: CommandSpec,
  context: WorktreeContext,
  timeoutMs: number,
  signal: AbortSignal | undefined,
  phase: "test" | "suite" | "setup",
  test?: DiscoveredTest,
  controls?: string,
): Promise<ProcessEvidence> {
  signal?.throwIfAborted();
  const startedAt = new Date().toISOString();
  const started = performance.now();
  // Nested pytest projects must not discover the checkout's pyproject.toml.
  // Both directories live inside the managed worktree container for cleanup.
  const pytestTemp =
    adapter.name === "python" && phase !== "setup"
      ? resolve(context.worktreeRoot, "..", context.role === "base" ? "b" : "h")
      : undefined;
  const raw = await runCommand(command, {
    cwd: resolve(context.worktreeRoot, context.projectRoot),
    timeoutMs,
    ...(phase === "suite" ? { maxOutputBytes: 4_000_000 } : {}),
    signal,
    ...(pytestTemp
      ? {
          env: {
            PYTEST_DEBUG_TEMPROOT: pytestTemp,
            PATCHPROOF_CONTROLS:
              controls ??
              (phase === "suite"
                ? JSON.stringify(context.configuration.expectedSuiteFailures)
                : undefined) ??
              "",
          },
        }
      : {}),
    redactions: [
      context.repositoryRoot,
      context.worktreeRoot,
      ...(pytestTemp ? [pytestTemp] : []),
      ...secretEnvironmentValues(),
    ],
  });
  signal?.throwIfAborted();
  const outcome =
    phase === "setup" ? normalizeGeneric(raw) : adapter.normalize(raw, phase, test, context);
  const run = evidence(command, context.role, startedAt, started, raw, outcome);
  const pytestCases =
    adapter.name === "python" && phase === "test" && test && !context.configuration.targetedTest
      ? pytestCaseSummary(raw, test)
      : undefined;
  return pytestCases ? { ...run, pytestCases } : run;
}

export async function prepareRun(options: EngineOptions): Promise<PreparedRun> {
  const startedAt = new Date().toISOString();
  const started = performance.now();
  options.signal?.throwIfAborted();
  const {
    root,
    baseSha,
    headSha,
    dirty,
    selected,
    context,
    baseSnapshot,
    diagnostics,
    tests,
    eligible,
    support,
    commands,
  } = await analyze(options, true);
  options.signal?.throwIfAborted();
  const preview: ExecutionPreview = {
    repositoryRoot: root,
    baseSha,
    headSha,
    adapter: selected.adapter.name,
    projectRoot: selected.projectRoot,
    commands: [...displayPlan("base", commands.base), ...displayPlan("head", commands)].map(
      (line) => redactText(line, { repositoryRoot: root }),
    ),
  };

  return {
    preview,
    async execute() {
      const globalDiagnostics: Diagnostic[] = [...diagnostics];
      let completed: PatchProofReport | undefined;
      let worktrees: Awaited<ReturnType<typeof createWorktrees>> | undefined;
      try {
        options.signal?.throwIfAborted();
        if (
          context.configuration.expectedSuiteFailures &&
          (selected.adapter.name !== "python" || context.configuration.suite)
        ) {
          throw new Error("Suite replays require the built-in pytest suite.");
        }
        const expectedFailures = options.config.tests.expectedFailures ?? {};
        const expectedFailureIds = Object.keys(expectedFailures);
        const groupedRules = groupFailureRules(
          eligible,
          expectedFailures,
          selected.adapter.name === "python" && !options.config.execution.targetedTest,
        );
        if (expectedFailureIds.length && !selected.adapter.extractFailureReason) {
          throw new Error(`The ${selected.adapter.name} adapter cannot extract failure reasons.`);
        }
        const deleted = tests.filter((test) => test.changeKind === "deleted");
        for (const test of deleted) {
          globalDiagnostics.push({
            code: "PP_TEST_DELETED",
            severity: "warning",
            summary: `Deleted test '${test.id}' cannot be proven.`,
          });
        }
        options.onProgress?.("Creating isolated Git worktrees");
        worktrees = await createWorktrees(root, baseSha, headSha);
        if (selected.adapter.name === "python") {
          await mkdir(resolve(worktrees.root, "b"), { mode: 0o700 });
          await mkdir(resolve(worktrees.root, "h"), { mode: 0o700 });
        }
        const baseContext = worktreeContext(
          { ...context, snapshot: baseSnapshot },
          worktrees.base,
          "base",
        );
        const headContext = worktreeContext(context, worktrees.head, "head");
        const setupBase = await selected.adapter.setupPlan(baseContext);
        const setupHead = await selected.adapter.setupPlan(headContext);
        if (setupBase) {
          options.onProgress?.("Preparing base dependencies");
          const setup = await execute(
            selected.adapter,
            setupBase,
            baseContext,
            options.config.execution.suiteTimeoutSeconds * 1000,
            options.signal,
            "setup",
          );
          if (setup.outcome !== "pass") {
            throw new Error(`Base setup failed (${setup.outcome}).\n${failureDetail(setup)}`);
          }
        }
        if (setupHead) {
          options.onProgress?.("Preparing head dependencies");
          const setup = await execute(
            selected.adapter,
            setupHead,
            headContext,
            options.config.execution.suiteTimeoutSeconds * 1000,
            options.signal,
            "setup",
          );
          if (setup.outcome !== "pass") {
            throw new Error(`Head setup failed (${setup.outcome}).\n${failureDetail(setup)}`);
          }
        }

        options.onProgress?.("Comparing base and head suites");
        const [baseSuiteCommand, headSuiteCommand] = await Promise.all([
          selected.adapter.suitePlan(baseContext),
          selected.adapter.suitePlan(headContext),
        ]);
        const [baseSuite, headSuite] = await runPair([
          execute(
            selected.adapter,
            baseSuiteCommand,
            baseContext,
            options.config.execution.suiteTimeoutSeconds * 1000,
            options.signal,
            "suite",
          ),
          execute(
            selected.adapter,
            headSuiteCommand,
            headContext,
            options.config.execution.suiteTimeoutSeconds * 1000,
            options.signal,
            "suite",
          ),
        ]);
        let suiteStatus = compareSuites(baseSuite.outcome, headSuite.outcome);
        if (
          context.configuration.expectedSuiteFailures &&
          baseSuite.outcome === "test_exception" &&
          headSuite.outcome === "pass"
        ) {
          const names = (run: ProcessEvidence) => pytestNames(run.stdout + "\n" + run.stderr) ?? [];
          const before = names(baseSuite);
          const after = new Set(names(headSuite));
          if (before.length && before.every((id) => after.has(id))) suiteStatus = "improved";
        }
        const suite: SuiteEvidence = {
          status: suiteStatus,
          base: baseSuite,
          head: headSuite,
          diagnostics:
            suiteStatus === "improved" && baseSuite.outcome === "test_exception"
              ? [
                  {
                    code: "PP_SUITE_REPLAY_VERIFIED",
                    severity: "info",
                    summary:
                      "All configured suite exceptions replayed on base, and every executed base case passed on head.",
                  },
                ]
              : suiteStatus === "regression"
                ? [
                    {
                      code: "PP_HEAD_SUITE_REGRESSION",
                      severity: "error",
                      summary: "The suite passes on base and fails on head.",
                    },
                  ]
                : suiteStatus === "pre_existing_failure"
                  ? [
                      {
                        code: "PP_SUITE_PRE_EXISTING_FAILURE",
                        severity: "warning",
                        summary:
                          "Both suites failed. The failures may differ, so review both logs.",
                      },
                    ]
                  : suiteStatus === "inconclusive"
                    ? explainRun("suite", baseSuite, headSuite)
                    : [],
        };

        options.signal?.throwIfAborted();
        const transplant = [...new Set([...eligible.map((test) => test.file), ...support])];
        const allowed = [
          ...options.config.tests.include.map((pattern) =>
            repositoryPattern(selected.projectRoot, pattern),
          ),
          ...options.config.tests.support.map((pattern) =>
            repositoryPattern(selected.projectRoot, pattern),
          ),
          "**/*.test.{js,jsx,ts,tsx,mjs,cjs}",
          "**/*.spec.{js,jsx,ts,tsx,mjs,cjs}",
          "**/test_*.py",
          "**/*_test.py",
        ];
        if (transplant.length) {
          options.onProgress?.("Transplanting selected tests onto base");
          await transplantFiles(
            root,
            headSha,
            worktrees.base,
            transplant,
            allowed,
            context.snapshot,
          );
        }

        const testEvidence: TestEvidence[] = [];
        for (const test of eligible) {
          options.signal?.throwIfAborted();
          options.onProgress?.(`Evaluating ${test.id}`);
          testEvidence.push(
            await evaluateTest(
              selected.adapter,
              test,
              baseContext,
              headContext,
              options.config.execution.timeoutSeconds * 1000,
              groupedRules.get(test.id),
              expectedFailureIds.length > 0,
              options.signal,
            ),
          );
        }
        options.signal?.throwIfAborted();
        const aggregate = aggregateStatus(
          testEvidence.map((test) => test.status),
          suite.status,
        );
        const report: PatchProofReport = {
          schemaVersion: 1,
          tool: { name: TOOL_NAME, version: TOOL_VERSION },
          repository: {
            root: "<repository>",
            projectRoot: selected.projectRoot,
            baseSha,
            headSha,
            dirtyOverride: dirty && options.allowDirty,
          },
          execution: {
            adapter: selected.adapter.name,
            consent: options.consent,
            startedAt,
            durationMs: Math.round(performance.now() - started),
          },
          tests: testEvidence,
          suite,
          aggregate,
          diagnostics: globalDiagnostics,
          limitations: [
            options.selectors?.length
              ? "Explicit selection replaces changed-test discovery. Unselected tests are outside this proof."
              : "PatchProof selects changed tests; it does not infer the production bug or prove the entire patch.",
            "Proof applies only to the reported tests and revisions.",
            "Commands run on the host with the current user's permissions.",
            ...(dirty && options.allowDirty
              ? ["Uncommitted active-worktree changes were excluded from the comparison."]
              : []),
          ],
        };
        completed = sanitizeReport(report, {
          repositoryRoot: root,
          worktreeRoot: worktrees.root,
        });
      } finally {
        if (worktrees && !options.config.execution.keepWorktrees) {
          const failures = await worktrees.cleanup().catch((error: unknown) => [String(error)]);
          if (failures.length) {
            if (completed)
              completed = {
                ...completed,
                diagnostics: [
                  ...completed.diagnostics,
                  {
                    code: "PP_CLEANUP_INCOMPLETE",
                    severity: "warning",
                    summary:
                      "Temporary Git worktrees could not be removed. Review git worktree list.",
                  },
                ],
              };
            options.onProgress?.(`Cleanup incomplete: ${failures.join("; ")}`);
          }
        } else if (worktrees) {
          options.onProgress?.(`Retained worktrees at ${worktrees.root}`);
        }
      }
      return completed;
    },
  };
}

async function evaluateTest(
  adapter: PatchProofAdapter,
  test: DiscoveredTest,
  baseContext: WorktreeContext,
  headContext: WorktreeContext,
  timeoutMs: number,
  rules: ReadonlyMap<string, ExpectedFailureRule> | undefined,
  reasonChecksEnabled: boolean,
  signal?: AbortSignal,
): Promise<TestEvidence> {
  try {
    const [baseCommand, headCommand] = await Promise.all([
      adapter.targetedTestPlan(test, baseContext),
      adapter.targetedTestPlan(test, headContext),
    ]);
    const checked = [...(rules ?? [])].filter(([, r]) => r.source || r.jsonschemaReplay);
    const controls = checked.length ? JSON.stringify(Object.fromEntries(checked)) : undefined;
    const [base, head] = await runPair([
      execute(adapter, baseCommand, baseContext, timeoutMs, signal, "test", test, controls),
      execute(adapter, headCommand, headContext, timeoutMs, signal, "test", test, controls),
    ]);
    let status = classifyTest(base.outcome, head.outcome);
    const reasonDiagnostics: Diagnostic[] = [];
    const problem = verifyTargets(base, head, test, baseContext);
    const expectedFailure = rules?.get(test.id);
    if (problem) {
      status = "inconclusive";
      reasonDiagnostics.push(problem);
    } else if (controls) {
      const ids = checked.map(([id]) => id);
      const verified =
        base.outcome === "test_exception" &&
        head.outcome === "pass" &&
        matchPytestExceptions(base, rules).status === "proven" &&
        verifiedReplays(base, ids, "base") &&
        verifiedReplays(head, ids, "head");
      status = verified ? "proven" : "inconclusive";
      reasonDiagnostics.push(
        verified
          ? {
              code: "PP_REPLAY_VERIFIED",
              severity: "info",
              summary: "The exact exception and all configured replay checks matched.",
            }
          : {
              code: "PP_REPLAY_INCONCLUSIVE",
              severity: "warning",
              summary:
                "The exception, source or replay controls could not be verified on both revisions.",
            },
      );
    } else if (base.outcome === "test_exception" && head.outcome === "pass") {
      const match = matchPytestExceptions(base, rules);
      status = match.status;
      reasonDiagnostics.push(match.diagnostic);
    } else if (rules && !expectedFailure && status === "proven") {
      status = "not_proven";
      reasonDiagnostics.push({
        code: "PP_REASON_MISMATCH",
        severity: "warning",
        summary: "Expected pytest parameter exceptions, but the base failed an assertion.",
      });
    } else if (expectedFailure && base.outcome === "assertion_failure" && head.outcome === "pass") {
      const observed = adapter.extractFailureReason?.(base, test) ?? { status: "unavailable" };
      const reason = classifyExpectedFailure(base.outcome, head.outcome, expectedFailure, observed);
      status = reason.status;
      const summaries: Record<typeof reason.code, string> = {
        PP_REASON_MATCH: "The base failure exactly matches the configured expected reason.",
        PP_REASON_MISMATCH: "The base failure does not match the configured expected reason.",
        PP_REASON_PARTIAL_MATCH:
          "The base failure contains the diagnostic literal but is not an exact reason match.",
        PP_REASON_AMBIGUOUS: "Multiple base failure reasons prevented exact attribution.",
        PP_REASON_UNAVAILABLE: "A structured base failure reason was unavailable.",
        PP_REASON_TRUNCATED: "Truncated base output prevented exact failure-reason matching.",
      };
      reasonDiagnostics.push({
        code: reason.code,
        severity: reason.status === "proven" ? "info" : "warning",
        summary: summaries[reason.code],
      });
    } else if (reasonChecksEnabled && !expectedFailure) {
      reasonDiagnostics.push({
        code: "PP_REASON_NOT_CHECKED",
        severity: "info",
        summary: "No expected-failure rule was configured for this test.",
      });
    }
    return {
      id: test.id,
      file: test.file,
      displayName: test.displayName,
      granularity: test.granularity,
      selection: {
        changedRanges: test.changedRanges,
        ...(test.sourceRange ? { sourceRange: test.sourceRange } : {}),
        reason: test.selectionReason,
        ...(test.fallbackReason ? { fallbackReason: test.fallbackReason } : {}),
      },
      status,
      base,
      head,
      diagnostics: [
        ...test.diagnostics,
        ...reasonDiagnostics,
        ...(status === "inconclusive" ? explainRun("target", base, head) : []),
      ],
    };
  } catch (error) {
    signal?.throwIfAborted();
    return {
      id: test.id,
      file: test.file,
      displayName: test.displayName,
      granularity: test.granularity,
      selection: {
        changedRanges: test.changedRanges,
        ...(test.sourceRange ? { sourceRange: test.sourceRange } : {}),
        reason: test.selectionReason,
        ...(test.fallbackReason ? { fallbackReason: test.fallbackReason } : {}),
      },
      status: "inconclusive",
      diagnostics: [
        ...test.diagnostics,
        {
          code: "PP_TEST_EXECUTION_FAILED",
          severity: "error",
          summary: "The test could not be evaluated reliably.",
          detail: String(error),
        },
      ],
    };
  }
}

export interface InspectOptions {
  readonly repositoryRoot: string;
  readonly config: PatchProofConfig;
  readonly allowDirty: boolean;
  readonly selectors?: readonly string[] | undefined;
}

async function analyze(options: InspectOptions, checking: boolean) {
  const root = options.repositoryRoot;
  const baseRef = options.config.base ?? (await mergeBase(root, options.config.head ?? "HEAD"));
  const headRef = options.config.head ?? "HEAD";
  const [baseSha, headSha, dirty] = await Promise.all([
    resolveRevision(root, baseRef),
    resolveRevision(root, headRef),
    isDirty(root),
  ]);
  if (dirty && !options.allowDirty) {
    throw new Error("The active worktree is dirty. Commit/stash changes or pass --allow-dirty.");
  }
  if (checking && baseSha === headSha) {
    throw new Error(
      "Base and head resolve to the same commit, so there is no patch to prove. Check out a feature/demo branch or pass --base origin/main --head <branch-or-commit>.",
    );
  }
  if (!(await isAncestor(root, baseSha, headSha))) {
    throw new Error("Base is not an ancestor of head. Choose a valid comparison base.");
  }
  const [snapshot, baseSnapshot, diff] = await Promise.all([
    snapshotAtRevision(root, headSha),
    snapshotAtRevision(root, baseSha),
    computeDiff(root, baseSha, headSha),
  ]);
  const selected = await chooseAdapter(
    root,
    options.config.adapter,
    options.config.projectRoot,
    snapshot,
  );
  const context = { ...adapterContext(root, selected.projectRoot, options.config), snapshot };
  const diagnostics = await selected.adapter.validate(context);
  if (diagnostics.some((item) => item.severity === "error")) {
    throw new Error(diagnostics.map((item) => item.summary).join(" "));
  }
  const tests = await selectTests(selected.adapter, context, diff, options.selectors);
  const eligible = tests.filter((test) => test.changeKind !== "deleted");
  const support = await selected.adapter.supportFiles(context, diff);
  const previewCommands = async (role: "base" | "head"): Promise<InspectionCommands> => {
    const preview = worktreeContext(
      { ...context, snapshot: role === "base" ? baseSnapshot : snapshot },
      root,
      role,
    );
    const [setup, suite] = await Promise.all([
      selected.adapter.setupPlan(preview),
      selected.adapter.suitePlan(preview),
    ]);
    const targeted = await Promise.all(
      eligible.map(async (test) => ({
        testId: test.id,
        command: (await selected.adapter.targetedTestPlan(test, preview)).display,
      })),
    );
    return { setup: setup?.display ?? "none", suite: suite.display, targeted };
  };
  const [base, head] = await Promise.all([previewCommands("base"), previewCommands("head")]);
  const commands = { ...head, base };
  return {
    root,
    baseSha,
    headSha,
    dirty,
    selected,
    context,
    baseSnapshot,
    diagnostics,
    tests,
    eligible,
    support,
    commands,
  };
}

function displayPlan(role: string, plan: InspectionCommands): string[] {
  return [
    role + " setup: " + plan.setup,
    role + " suite: " + plan.suite,
    ...plan.targeted.map((target) => role + " test: " + target.command),
  ];
}

// Do not remove worktrees while the other process is still running.
async function runPair(pair: [Promise<ProcessEvidence>, Promise<ProcessEvidence>]) {
  const [base, head] = await Promise.allSettled(pair);
  if (base.status === "rejected") throw base.reason;
  if (head.status === "rejected") throw head.reason;
  return [base.value, head.value] as const;
}

export async function inspectRun(options: InspectOptions): Promise<InspectionResult> {
  const { root, baseSha, headSha, dirty, selected, diagnostics, tests, support, commands } =
    await analyze(options, false);
  return sanitizeInspection(
    {
      schemaVersion: 1,
      tool: { name: TOOL_NAME, version: TOOL_VERSION },
      repository: {
        root: "<repository>",
        projectRoot: selected.projectRoot,
        baseSha,
        headSha,
        dirtyOverride: dirty && options.allowDirty,
      },
      adapter: selected.adapter.name,
      tests,
      supportFiles: support,
      commands,
      diagnostics,
      limitations: [
        options.selectors?.length
          ? "Inspection lists explicitly selected tests without executing repository code."
          : "Inspection identifies changed tests; it does not infer the production bug or execute repository code.",
        "Dynamic test definitions may require visible file-level fallback.",
      ],
    },
    { repositoryRoot: root },
  );
}
