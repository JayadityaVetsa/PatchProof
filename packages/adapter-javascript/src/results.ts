import type {
  DiscoveredTest,
  NormalizedOutcome,
  RawProcessResult,
  WorktreeContext,
} from "@patchproof/adapter-api";

type Assertion = {
  fullName?: string;
  title?: string;
  ancestorTitles?: string[];
  status: string;
  failureMessages?: string[];
  failureDetails?: { name?: string; matcherResult?: { pass?: boolean } }[];
};
interface Report {
  success: boolean;
  numFailedTests?: number;
  numPassedTests?: number;
  numFailedTestSuites?: number;
  testResults: { name?: string; status?: string; assertionResults: Assertion[] }[];
}

// A runner can emit diagnostics before its JSON. Never combine two different runs.
function reporter(output: string): Report | undefined {
  let found: Report | undefined;
  for (const line of output.split(/\r?\n/)) {
    if (!line.trimStart().startsWith("{")) continue;
    let data;
    try {
      data = JSON.parse(line);
    } catch {
      continue;
    }
    if (!data || !("testResults" in data || "success" in data)) continue;
    if (
      found ||
      typeof data.success !== "boolean" ||
      !Array.isArray(data.testResults) ||
      !data.testResults.every(
        (suite: Report["testResults"][number]) => suite && Array.isArray(suite.assertionResults),
      )
    ) {
      throw new Error("Incomplete or ambiguous runner output");
    }
    found = data;
  }
  return found;
}

export function executedNames(output: string): string[] | undefined {
  return reporter(output)
    ?.testResults.flatMap((s) => s.assertionResults)
    .filter((a) => a.status === "passed" || a.status === "failed")
    .map((a) => a.fullName ?? "")
    .sort();
}

function assertionOnly(a: Assertion): boolean {
  if (a.failureDetails?.length) {
    return a.failureDetails.every(
      (d) => d.name === "AssertionError" || d.matcherResult?.pass === false,
    );
  }
  return (
    !!a.failureMessages?.length &&
    a.failureMessages.every((m) => /^AssertionError(?:\b|:)/.test(m.trim()))
  );
}

export function fullName(test: DiscoveredTest): string {
  return test.nameParts?.join(" ") ?? test.displayName;
}

export function runnerPattern(test: DiscoveredTest): string {
  return "^" + fullName(test).replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&") + "$";
}

export function javascriptOutcome(
  result: RawProcessResult,
  phase: "test" | "suite",
  test?: DiscoveredTest,
  context?: WorktreeContext,
): NormalizedOutcome {
  if (result.interrupted) return "interrupted";
  if (result.timedOut) return "timeout";
  const invalid = "infrastructure_failure";
  if (result.signal || result.truncated || ![0, 1].includes(result.exitCode ?? -1)) return invalid;
  const text = result.stdout + "\n" + result.stderr;
  try {
    const report = reporter(text);
    if (!report) {
      const custom =
        phase === "suite" ? context?.configuration.suite : context?.configuration.targetedTest;
      if (context && !custom) return invalid;
      if (/no tests? (?:files? )?found|^\s*\d+\s+skipped\s*$/im.test(text)) return invalid;
      if (result.exitCode === 0) return "pass";
      return /^\s*AssertionError(?::|$)/m.test(text) ? "assertion_failure" : invalid;
    }
    const suites = report.testResults;
    if (test) {
      const path = suites[0]?.name?.replaceAll("\\", "/");
      const root = context?.worktreeRoot.replaceAll("\\", "/").replace(/\/$/, "");
      if (
        suites.length !== 1 ||
        !path ||
        ![test.file, "[REDACTED]/" + test.file, root + "/" + test.file].includes(path)
      )
        return invalid;
    }
    if (
      suites.some(
        (s) => s.status === "failed" && !s.assertionResults.some((a) => a.status === "failed"),
      )
    )
      return invalid;
    const all = suites.flatMap((s) => s.assertionResults);
    if (
      all.some(
        (a) => !["passed", "failed", "pending", "skipped", "todo", "disabled"].includes(a.status),
      )
    )
      return invalid;
    const run = all.filter((a) => a.status === "passed" || a.status === "failed");
    if (!run.length) return invalid;
    if (test) {
      const names = run.map((a) => a.fullName);
      if (names.some((n) => !n) || new Set(names).size !== names.length) return invalid;
      if (test.granularity === "case") {
        const name = fullName(test);
        if (
          run.length !== 1 ||
          names[0] !== name ||
          all.filter((a) => a.fullName === name).length !== 1
        )
          return invalid;
        if (
          test.nameParts &&
          run[0]?.ancestorTitles &&
          JSON.stringify([...run[0].ancestorTitles, run[0].title]) !==
            JSON.stringify(test.nameParts)
        )
          return invalid;
      }
    }
    const failed = run.filter((a) => a.status === "failed");
    if (
      (report.numFailedTests !== undefined && report.numFailedTests !== failed.length) ||
      (report.numPassedTests !== undefined && report.numPassedTests !== run.length - failed.length)
    )
      return invalid;
    if (!failed.length)
      return report.success && result.exitCode === 0 && !report.numFailedTestSuites
        ? "pass"
        : invalid;
    return !report.success && result.exitCode === 1 && failed.every(assertionOnly)
      ? "assertion_failure"
      : invalid;
  } catch {
    return invalid;
  }
}
