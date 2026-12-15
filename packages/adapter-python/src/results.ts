import type {
  DiscoveredTest,
  NormalizedOutcome,
  RawProcessResult,
  WorktreeContext,
} from "@patchproof/adapter-api";

// Register a small in-memory pytest plugin. Text summaries cannot distinguish
// assertions in the test call from errors in fixtures or collection.
export const probe = [
  "import json, pytest, sys",
  "calls = []",
  "errors = []",
  "class Evidence:",
  "    def pytest_runtest_makereport(self, item, call):",
  "        if call.when == 'call':",
  "            if call.excinfo is None: calls.append([item.nodeid, 'pass'])",
  "            elif call.excinfo.errisinstance(AssertionError): calls.append([item.nodeid, 'assertion'])",
  "            else: calls.append([item.nodeid, 'other'])",
  "    def pytest_runtest_logreport(self, report):",
  "        if report.when != 'call' and report.failed: errors.append(report.nodeid)",
  "        if report.when == 'call' and (report.skipped or hasattr(report, 'wasxfail')): errors.append(report.nodeid)",
  "    def pytest_collectreport(self, report):",
  "        if report.failed: errors.append(report.nodeid)",
  "code = pytest.main(sys.argv[1:], plugins=[Evidence()])",
  "print('\\nPATCHPROOF_PYTEST ' + json.dumps({'calls': calls, 'errors': errors}))",
  "sys.exit(code)",
].join("\n");

function record(output: string): { calls: [string, string][]; errors: string[] } | undefined {
  const rows = output.split(/\r?\n/).filter((line) => line.startsWith("PATCHPROOF_PYTEST "));
  if (rows.length > 1) throw new Error("More than one pytest report");
  if (rows.length) return JSON.parse(rows[0]!.slice("PATCHPROOF_PYTEST ".length));
}
export function pytestNames(output: string): string[] | undefined {
  return record(output)
    ?.calls.map(([id]) => id)
    .sort();
}
export function pythonOutcome(
  result: RawProcessResult,
  phase: "test" | "suite",
  test?: DiscoveredTest,
  context?: WorktreeContext,
): NormalizedOutcome {
  if (result.interrupted) return "interrupted";
  if (result.timedOut) return "timeout";
  const invalid = "infrastructure_failure";
  if (result.signal || result.truncated) return invalid;
  const text = result.stdout + "\n" + result.stderr;
  try {
    const report = record(text);
    if (report) {
      if (report.errors.length || !report.calls.length) return invalid;
      const ids = new Set<string>();
      for (const [id, status] of report.calls) {
        if (ids.has(id) || !["pass", "assertion"].includes(status)) return invalid;
        ids.add(id);
        if (
          test &&
          (test.granularity === "file"
            ? !id.startsWith(test.id + "::")
            : id !== test.id && !id.startsWith(test.id + "["))
        )
          return invalid;
      }
      const failed = report.calls.some(([, status]) => status === "assertion");
      return failed
        ? result.exitCode === 1
          ? "assertion_failure"
          : invalid
        : result.exitCode === 0
          ? "pass"
          : invalid;
    }
  } catch {
    return invalid;
  }
  const custom =
    phase === "test" ? context?.configuration.targetedTest : context?.configuration.suite;
  if (phase === "test" && context && !custom) return invalid;
  if (/no tests ran|\b[1-9]\d* errors?\b/i.test(text)) return invalid;
  if (
    /\b[1-9]\d* (?:skipped|xfailed)\b/i.test(text) &&
    (phase === "test" || !/\b[1-9]\d* (?:passed|failed)\b/.test(text))
  )
    return invalid;
  if (result.exitCode === 0) return "pass";
  return result.exitCode === 1 && /^(?:E\s+)?AssertionError(?::|$)|^E\s+assert\s/m.test(text)
    ? "assertion_failure"
    : invalid;
}
