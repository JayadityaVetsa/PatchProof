import { javascriptOutcome, runnerPattern } from "./results.js";
export { executedNames } from "./results.js";
import { readFile, readdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { parse } from "@babel/parser";
import type {
  AdapterContext,
  CommandSpec,
  DetectionResult,
  Diagnostic,
  DiscoveredTest,
  FailureReasonExtraction,
  NormalizedOutcome,
  PatchProofAdapter,
  ProcessEvidence,
  RawProcessResult,
  RepositoryDiff,
  RepositorySnapshot,
  WorktreeContext,
} from "@patchproof/adapter-api";
import { commandFromTemplate, pathInProject, projectRootsIn } from "@patchproof/adapter-api";
import { minimatch } from "minimatch";

const TEST_DEFAULTS = ["**/*.test.{js,jsx,ts,tsx,mjs,cjs}", "**/*.spec.{js,jsx,ts,tsx,mjs,cjs}"];
const SKIP_DIRECTORIES = new Set([".git", "node_modules", "dist", "build", "coverage", ".next"]);

async function findManifests(root: string, depth = 0): Promise<string[]> {
  if (depth > 4) return [];
  const result: string[] = [];
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return result;
  }
  if (entries.some((entry) => entry.isFile() && entry.name === "package.json")) result.push(root);
  for (const entry of entries) {
    if (entry.isDirectory() && !SKIP_DIRECTORIES.has(entry.name)) {
      result.push(...(await findManifests(join(root, entry.name), depth + 1)));
    }
  }
  return result;
}

async function packageData(
  root: string,
  snapshot?: RepositorySnapshot,
  projectRoot = ".",
): Promise<any> {
  return JSON.parse(
    snapshot
      ? await snapshot.readFile(
          projectRoot === "." ? "package.json" : projectRoot + "/package.json",
        )
      : await readFile(join(root, "package.json"), "utf8"),
  );
}

function framework(data: any): "vitest" | "jest" | null {
  const dependencies = {
    ...(data.dependencies ?? {}),
    ...(data.devDependencies ?? {}),
    ...(data.peerDependencies ?? {}),
  };
  if (dependencies.vitest) return "vitest";
  if (dependencies.jest || dependencies["@jest/core"]) return "jest";
  const test = String(data.scripts?.test ?? "");
  if (/\bvitest\b/.test(test)) return "vitest";
  if (/\bjest\b/.test(test)) return "jest";
  return null;
}

function matchesTest(path: string, context: AdapterContext): boolean {
  const includes = context.configuration.include.length
    ? context.configuration.include
    : TEST_DEFAULTS;
  return (
    includes.some((pattern) => minimatch(path, pattern, { dot: true, nonegate: true })) &&
    !context.configuration.exclude.some((pattern) =>
      minimatch(path, pattern, { dot: true, nonegate: true }),
    )
  );
}

function literalName(node: any): string | null {
  if (node?.type === "StringLiteral") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0]?.value?.cooked ?? null;
  }
  return null;
}

function callRoot(node: any): string {
  if (!node) return "";
  if (node.type === "Identifier") return node.name;
  if (node.type === "MemberExpression") return callRoot(node.object);
  if (node.type === "CallExpression") return callRoot(node.callee);
  return "";
}

interface TestCase {
  name: string;
  nameParts: string[];
  parameterized: boolean;
  line: number;
  endLine: number;
}

function testCases(source: string): TestCase[] {
  const ast = parse(source, {
    sourceType: "unambiguous",
    plugins: ["typescript", "jsx", "decorators-legacy"],
    errorRecovery: true,
  });
  const found: TestCase[] = [];
  const visit = (node: any, parents: string[], table = false) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "CallExpression") {
      const call = callRoot(node.callee);
      if (["test", "it"].includes(call)) {
        const name = literalName(node.arguments?.[0]);
        const line = node.loc?.start?.line;
        const endLine = node.loc?.end?.line;
        if (name && line && endLine) {
          const nameParts = [...parents, name];
          found.push({
            name: nameParts.join(" > "),
            nameParts,
            parameterized: table || node.callee.type === "CallExpression",
            line,
            endLine,
          });
        }
      }
      if (["describe", "suite"].includes(call)) {
        const name = literalName(node.arguments?.[0]);
        const callback = node.arguments?.[1];
        if (name && callback) {
          visit(callback.body, [...parents, name], table || node.callee.type === "CallExpression");
          return;
        }
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach((child) => visit(child, parents, table));
      else if (value && typeof value === "object" && value !== node.loc)
        visit(value, parents, table);
    }
  };
  visit(ast.program, []);
  return found;
}

async function packageManager(
  root: string,
  context: WorktreeContext,
): Promise<"pnpm" | "npm" | "yarn" | "bun"> {
  const files = context.snapshot ? undefined : await readdir(root);
  const has = (name: string) =>
    context.snapshot
      ? context.snapshot.files.has(
          context.projectRoot === "." ? name : context.projectRoot + "/" + name,
        )
      : files!.includes(name);
  if (has("pnpm-lock.yaml")) return "pnpm";
  if (has("yarn.lock")) return "yarn";
  if (has("bun.lock") || has("bun.lockb")) return "bun";
  return "npm";
}

function structuredFailureReason(output: string): FailureReasonExtraction {
  const candidates = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{") && line.endsWith("}"));
  for (const candidate of candidates.reverse()) {
    try {
      const data = JSON.parse(candidate) as {
        testResults?: readonly {
          assertionResults?: readonly {
            status?: string;
            failureMessages?: readonly string[];
            failureDetails?: readonly {
              name?: string;
              message?: string;
              matcherResult?: { message?: string };
            }[];
          }[];
        }[];
      };
      const failed =
        data.testResults
          ?.flatMap((suite) => suite.assertionResults ?? [])
          .filter((assertion) => assertion.status === "failed") ?? [];
      if (failed.length > 1) return { status: "ambiguous" };
      const assertion = failed[0];
      if (!assertion) continue;
      if (
        (assertion.failureDetails?.length ?? 0) > 1 ||
        (assertion.failureMessages?.length ?? 0) > 1
      )
        return { status: "ambiguous" };
      const detail = assertion.failureDetails?.[0];
      const rendered =
        detail?.message ?? detail?.matcherResult?.message ?? assertion.failureMessages?.[0];
      if (!rendered) return { status: "unavailable" };
      const firstLine =
        rendered
          .split(/\r?\n/)
          .find((line) => line.trim())
          ?.trim() ?? "";
      const prefixed = /^(?<type>[A-Za-z_$][\w.$]*(?:Error|Exception)):\s*(?<message>.*)$/.exec(
        firstLine,
      );
      const type = detail?.name ?? prefixed?.groups?.type;
      const message = prefixed?.groups?.message ?? firstLine;
      return type && message ? { status: "available", type, message } : { status: "unavailable" };
    } catch {
      // Try an earlier structured reporter line.
    }
  }
  return { status: "unavailable" };
}

export class JavaScriptAdapter implements PatchProofAdapter {
  readonly name = "javascript" as const;

  async detect(repositoryRoot: string, snapshot?: RepositorySnapshot): Promise<DetectionResult> {
    const roots = snapshot
      ? projectRootsIn(snapshot, ["package.json"], SKIP_DIRECTORIES)
      : (await findManifests(repositoryRoot)).map(
          (root) => relative(repositoryRoot, root).replaceAll("\\", "/") || ".",
        );
    const supported: string[] = [];
    const evidence: string[] = [];
    for (const root of roots) {
      try {
        const data = await packageData(resolve(repositoryRoot, root), snapshot, root);
        const detected = framework(data);
        if (detected) {
          supported.push(root);
          evidence.push(`${root}/package.json (${detected})`);
        }
      } catch {
        // Invalid manifests are diagnosed after explicit project selection.
      }
    }
    return {
      adapter: this.name,
      confidence: supported.length ? "high" : roots.length ? "low" : "none",
      projectRoots: supported.length ? supported : roots,
      evidence,
    };
  }

  async validate(context: AdapterContext): Promise<readonly Diagnostic[]> {
    try {
      const detected = framework(
        await packageData(
          resolve(context.repositoryRoot, context.projectRoot),
          context.snapshot,
          context.projectRoot,
        ),
      );
      return detected || context.configuration.targetedTest
        ? []
        : [
            {
              code: "PP_ADAPTER_UNSUPPORTED_FRAMEWORK",
              severity: "error",
              summary: "No Vitest or Jest configuration was detected.",
              remediation: "Configure execution.targetedTest and execution.suite explicitly.",
            },
          ];
    } catch (error) {
      return [
        {
          code: "PP_ADAPTER_INVALID_MANIFEST",
          severity: "error",
          summary: "Unable to read package.json.",
          detail: String(error),
        },
      ];
    }
  }

  async discoverTests(
    context: AdapterContext,
    diff: RepositoryDiff,
  ): Promise<readonly DiscoveredTest[]> {
    const tests: DiscoveredTest[] = [];
    for (const entry of diff.entries) {
      const projectPath = pathInProject(context.projectRoot, entry.path);
      if (!projectPath || !matchesTest(projectPath, context)) continue;
      if (entry.status === "deleted") {
        tests.push({
          id: projectPath,
          file: entry.path,
          displayName: projectPath,
          changeKind: "deleted",
          granularity: "file",
          changedRanges: entry.changedRanges,
          selectionReason: "The test file was deleted and cannot be evaluated.",
          diagnostics: [],
        });
        continue;
      }
      try {
        const source = context.snapshot
          ? await context.snapshot.readFile(entry.path)
          : await readFile(resolve(context.repositoryRoot, entry.path), "utf8");
        const cases = testCases(source).filter(
          (item) =>
            entry.status === "added" ||
            entry.addedLines.some((line) => line >= item.line && line <= item.endLine),
        );
        if (cases.length) {
          tests.push(
            ...cases.map((item) => ({
              id: `${projectPath}::${item.name}`,
              file: entry.path,
              displayName: item.name,
              nameParts: item.nameParts,
              ...(item.parameterized ? { parameterized: true } : {}),
              changeKind: entry.status === "added" ? ("added" as const) : ("modified" as const),
              granularity: "case" as const,
              line: item.line,
              sourceRange: { startLine: item.line, endLine: item.endLine },
              changedRanges: entry.changedRanges,
              selectionReason:
                entry.status === "added"
                  ? "The test was added in the head revision."
                  : "Changed lines overlap the test's source span.",
              diagnostics: [],
            })),
          );
        } else {
          tests.push({
            id: projectPath,
            file: entry.path,
            displayName: projectPath,
            changeKind: entry.status === "added" ? "added" : "modified",
            granularity: "file",
            changedRanges: entry.changedRanges,
            selectionReason: "The changed test file could not be targeted reliably by case.",
            fallbackReason: "No statically targetable changed test declaration was found.",
            diagnostics: [
              {
                code: "PP_DISCOVERY_FILE_FALLBACK",
                severity: "warning",
                summary: "Dynamic or ambiguous test syntax required file-level targeting.",
              },
            ],
          });
        }
      } catch (error) {
        tests.push({
          id: projectPath,
          file: entry.path,
          displayName: projectPath,
          changeKind: entry.status === "added" ? "added" : "modified",
          granularity: "file",
          changedRanges: entry.changedRanges,
          selectionReason: "The changed test file could not be parsed reliably.",
          fallbackReason: String(error),
          diagnostics: [
            {
              code: "PP_DISCOVERY_FILE_FALLBACK",
              severity: "warning",
              summary: "Test parsing failed; using file-level targeting.",
              detail: String(error),
            },
          ],
        });
      }
    }
    return tests;
  }

  async supportFiles(context: AdapterContext, diff: RepositoryDiff): Promise<readonly string[]> {
    return diff.entries
      .filter(
        (entry) =>
          entry.status !== "deleted" &&
          Boolean(pathInProject(context.projectRoot, entry.path)) &&
          context.configuration.support.some(
            (pattern) =>
              minimatch(pathInProject(context.projectRoot, entry.path), pattern, {
                dot: true,
                nonegate: true,
              }) ||
              (pattern.startsWith(`${context.projectRoot}/`) &&
                minimatch(entry.path, pattern, { dot: true, nonegate: true })),
          ),
      )
      .map((entry) => entry.path);
  }

  async setupPlan(context: WorktreeContext): Promise<CommandSpec | null> {
    if (context.configuration.setup) {
      return commandFromTemplate(context.configuration.setup, { worktree: context.worktreeRoot });
    }
    const root = resolve(context.worktreeRoot, context.projectRoot);
    const manager = await packageManager(root, context);
    const templates = {
      pnpm: ["pnpm", "install", "--frozen-lockfile"],
      npm: ["npm", "ci"],
      yarn: ["yarn", "install", "--immutable"],
      bun: ["bun", "install", "--frozen-lockfile"],
    } as const;
    return commandFromTemplate(templates[manager], { worktree: context.worktreeRoot });
  }

  async targetedTestPlan(test: DiscoveredTest, context: WorktreeContext): Promise<CommandSpec> {
    if (context.configuration.targetedTest) {
      return commandFromTemplate(context.configuration.targetedTest, {
        test_id: test.id,
        test_file: test.file,
        worktree: context.worktreeRoot,
      });
    }
    const root = resolve(context.worktreeRoot, context.projectRoot);
    const data = await packageData(root, context.snapshot, context.projectRoot);
    const detected = framework(data);
    const manager = await packageManager(root, context);
    const runner = manager === "npm" ? ["npx", "--no-install"] : [manager, "exec"];
    const projectFile =
      context.projectRoot === "." ? test.file : test.file.slice(context.projectRoot.length + 1);
    const args =
      detected === "vitest"
        ? [
            ...runner,
            "vitest",
            "run",
            "--reporter=json",
            projectFile,
            ...(test.granularity === "case" ? ["-t", runnerPattern(test)] : []),
          ]
        : [
            ...runner,
            "jest",
            "--runInBand",
            "--json",
            "--runTestsByPath",
            projectFile,
            ...(test.granularity === "case" ? ["-t", runnerPattern(test)] : []),
          ];
    return commandFromTemplate(args, {});
  }

  async suitePlan(context: WorktreeContext): Promise<CommandSpec> {
    if (context.configuration.suite) {
      return commandFromTemplate(context.configuration.suite, { worktree: context.worktreeRoot });
    }
    const root = resolve(context.worktreeRoot, context.projectRoot);
    const manager = await packageManager(root, context);
    const detected = framework(await packageData(root, context.snapshot, context.projectRoot));
    const runner = manager === "npm" ? ["npx", "--no-install"] : [manager, "exec"];
    return commandFromTemplate(
      detected === "vitest"
        ? [...runner, "vitest", "run", "--reporter=json"]
        : [...runner, "jest", "--runInBand", "--json"],
      {},
    );
  }

  normalize(
    result: RawProcessResult,
    phase: "test" | "suite" = "test",
    test?: DiscoveredTest,
    context?: WorktreeContext,
  ): NormalizedOutcome {
    return javascriptOutcome(result, phase, test, context);
  }

  extractFailureReason(result: ProcessEvidence): FailureReasonExtraction {
    if (result.truncated) return { status: "truncated" };
    return structuredFailureReason(`${result.stdout}\n${result.stderr}`);
  }
}
