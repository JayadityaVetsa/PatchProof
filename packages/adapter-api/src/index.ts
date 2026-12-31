export type AdapterName = "javascript" | "python";
export type TestStatus = "proven" | "not_proven" | "still_failing" | "inconclusive";
export type AggregateStatus = TestStatus | "no_tests" | "regression" | "error";
export type NormalizedOutcome =
  | "pass"
  | "assertion_failure"
  | "test_exception"
  | "infrastructure_failure"
  | "timeout"
  | "interrupted";
export type SuiteStatus =
  "healthy" | "regression" | "improved" | "pre_existing_failure" | "inconclusive" | "not_run";

export const TOOL_NAME = "patchproof" as const;
export { TOOL_VERSION } from "./version.generated.js";

export interface Diagnostic {
  readonly code: string;
  readonly severity: "info" | "warning" | "error";
  readonly summary: string;
  readonly detail?: string;
  readonly remediation?: string;
}

export interface CommandSpec {
  readonly executable?: string;
  readonly args?: readonly string[];
  readonly shell?: string;
  readonly display: string;
  readonly env?: Readonly<Record<string, string>>;
}

/** Call observations in execution order, not stable identities across revisions. */
export interface PytestCaseSummary {
  readonly total: number;
  readonly outcomes: readonly ("pass" | "assertion" | "exception" | "other")[];
}

export interface ProcessEvidence {
  readonly command: CommandSpec;
  readonly cwdRole: "source" | "base" | "head";
  readonly startedAt: string;
  readonly durationMs: number;
  readonly exitCode: number | null;
  readonly signal: string | null;
  readonly outcome: NormalizedOutcome;
  readonly stdout: string;
  readonly stderr: string;
  readonly truncated: boolean;
  readonly pytestCases?: PytestCaseSummary;
}

export interface RepositoryDiffEntry {
  readonly status: "added" | "modified" | "deleted" | "renamed";
  readonly path: string;
  readonly oldPath?: string;
  readonly addedLines: readonly number[];
  readonly changedRanges: readonly SourceRange[];
}

export interface RepositoryDiff {
  readonly baseSha: string;
  readonly headSha: string;
  readonly entries: readonly RepositoryDiffEntry[];
}

export interface DiscoveredTest {
  readonly id: string;
  readonly file: string;
  readonly displayName: string;
  /** Literal declaration names, before any framework-specific joining or formatting. */
  readonly nameParts?: readonly string[];
  readonly parameterized?: boolean;
  readonly changeKind: "unchanged" | "added" | "modified" | "deleted";
  readonly granularity: "case" | "file";
  readonly line?: number;
  readonly sourceRange?: SourceRange;
  readonly changedRanges: readonly SourceRange[];
  readonly selectionReason: string;
  readonly fallbackReason?: string;
  readonly diagnostics: readonly Diagnostic[];
}

export interface SourceRange {
  readonly startLine: number;
  readonly endLine: number;
}

export interface SelectionEvidence {
  readonly changedRanges: readonly SourceRange[];
  readonly sourceRange?: SourceRange;
  readonly reason: string;
  readonly fallbackReason?: string;
}

export interface DetectionResult {
  readonly adapter: AdapterName;
  readonly confidence: "none" | "low" | "high";
  readonly projectRoots: readonly string[];
  readonly evidence: readonly string[];
}

/** Paths are repository-relative, slash-separated regular files in one immutable Git tree. */
export interface RepositorySnapshot {
  readonly files: ReadonlySet<string>;
  readFile(path: string): Promise<string>;
}

export function projectRootsIn(
  snapshot: RepositorySnapshot,
  markers: readonly string[],
  skipped: ReadonlySet<string>,
): string[] {
  const roots = new Set<string>();
  for (const path of snapshot.files) {
    if (!markers.includes(path.slice(path.lastIndexOf("/") + 1))) continue;
    const parents = path.split("/").slice(0, -1);
    if (parents.length > 4 || parents.some((name) => skipped.has(name))) continue;
    roots.add(parents.join("/") || ".");
  }
  return [...roots];
}

export function pathInProject(projectRoot: string, path: string): string {
  if (projectRoot === ".") return path;
  return path.startsWith(`${projectRoot}/`) ? path.slice(projectRoot.length + 1) : "";
}

export interface AdapterContext {
  readonly repositoryRoot: string;
  readonly projectRoot: string;
  readonly configuration: AdapterConfiguration;
  readonly snapshot?: RepositorySnapshot;
}

export interface WorktreeContext extends AdapterContext {
  readonly worktreeRoot: string;
  readonly role: "base" | "head";
}

export interface AdapterConfiguration {
  readonly expectedSuiteFailures?: Readonly<Record<string, ExpectedFailureRule>> | undefined;
  readonly setup?: CommandTemplate | undefined;
  readonly targetedTest?: CommandTemplate | undefined;
  readonly suite?: CommandTemplate | undefined;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly support: readonly string[];
}

export interface ExpectedFailureRule {
  readonly source?: string | undefined;
  readonly jsonschemaReplay?:
    | {
        readonly validator:
          | "Draft3Validator"
          | "Draft4Validator"
          | "Draft6Validator"
          | "Draft7Validator"
          | "Draft201909Validator"
          | "Draft202012Validator";
        readonly schema: string;
        readonly instance: string;
        readonly validInstance: string;
        readonly keyword: string;
        readonly expectedMessage?: string | undefined;
      }
    | undefined;
  readonly type: string;
  readonly message: string;
  readonly contains?: string | undefined;
}

export type FailureReasonExtraction =
  | { readonly status: "available"; readonly type: string; readonly message: string }
  | { readonly status: "ambiguous" }
  | { readonly status: "unavailable" }
  | { readonly status: "truncated" };

export type CommandTemplate = string | readonly string[];

export interface PatchProofAdapter {
  readonly name: AdapterName;
  detect(repositoryRoot: string, snapshot?: RepositorySnapshot): Promise<DetectionResult>;
  validate(context: AdapterContext): Promise<readonly Diagnostic[]>;
  discoverTests(context: AdapterContext, diff: RepositoryDiff): Promise<readonly DiscoveredTest[]>;
  supportFiles(context: AdapterContext, diff: RepositoryDiff): Promise<readonly string[]>;
  setupPlan(context: WorktreeContext): Promise<CommandSpec | null>;
  targetedTestPlan(test: DiscoveredTest, context: WorktreeContext): Promise<CommandSpec>;
  suitePlan(context: WorktreeContext): Promise<CommandSpec>;
  normalize(
    result: RawProcessResult,
    phase: "test" | "suite",
    test?: DiscoveredTest,
    context?: WorktreeContext,
  ): NormalizedOutcome;
  extractFailureReason?(result: ProcessEvidence, test: DiscoveredTest): FailureReasonExtraction;
}

export interface RawProcessResult {
  readonly truncated?: boolean;
  readonly exitCode: number | null;
  readonly signal: string | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly interrupted: boolean;
}

export interface TestEvidence {
  readonly id: string;
  readonly file: string;
  readonly displayName: string;
  readonly granularity: "case" | "file";
  readonly selection: SelectionEvidence;
  readonly status: TestStatus;
  readonly base?: ProcessEvidence;
  readonly head?: ProcessEvidence;
  readonly diagnostics: readonly Diagnostic[];
}

export interface SuiteEvidence {
  readonly status: SuiteStatus;
  readonly base?: ProcessEvidence;
  readonly head?: ProcessEvidence;
  readonly diagnostics: readonly Diagnostic[];
}

export interface PatchProofReport {
  readonly schemaVersion: 1;
  readonly tool: { readonly name: typeof TOOL_NAME; readonly version: string };
  readonly repository: {
    readonly root: "<repository>";
    readonly projectRoot: string;
    readonly baseSha: string;
    readonly headSha: string;
    readonly dirtyOverride: boolean;
  };
  readonly execution: {
    readonly adapter: AdapterName;
    readonly consent: "interactive" | "flag" | "configuration" | "ci";
    readonly startedAt: string;
    readonly durationMs: number;
  };
  readonly tests: readonly TestEvidence[];
  readonly suite: SuiteEvidence;
  readonly aggregate: AggregateStatus;
  readonly diagnostics: readonly Diagnostic[];
  readonly limitations: readonly string[];
}

export interface InspectionCommands {
  readonly setup: string;
  readonly targeted: readonly { readonly testId: string; readonly command: string }[];
  readonly suite: string;
}

export interface InspectionResult {
  readonly schemaVersion: 1;
  readonly tool: { readonly name: typeof TOOL_NAME; readonly version: string };
  readonly repository: {
    readonly root: "<repository>";
    readonly projectRoot: string;
    readonly baseSha: string;
    readonly headSha: string;
    readonly dirtyOverride: boolean;
  };
  readonly adapter: AdapterName;
  readonly tests: readonly DiscoveredTest[];
  readonly supportFiles: readonly string[];
  /** Existing command fields refer to head. `base` describes the pre-transplant revision. */
  readonly commands: InspectionCommands & { readonly base?: InspectionCommands };
  readonly diagnostics: readonly Diagnostic[];
  readonly limitations: readonly string[];
}

export function commandFromTemplate(
  template: CommandTemplate,
  values: Readonly<Record<string, string>>,
): CommandSpec {
  const replace = (value: string): string =>
    value.replace(/\{(test_id|test_file|worktree)\}/g, (_, key: string) => values[key] ?? "");
  if (typeof template === "string") {
    for (const [key, value] of Object.entries(values)) {
      if (template.includes("{" + key + "}") && !/^[\p{L}\p{N}_.:/\\ @+-]+$/u.test(value)) {
        throw new Error("Use a command argument array for shell-sensitive placeholder values.");
      }
    }
    const shell = replace(template);
    return { shell, display: shell };
  }
  const [executable, ...args] = template.map(replace);
  if (!executable) throw new Error("Command array must contain an executable.");
  return { executable, args, display: [executable, ...args].join(" ") };
}
