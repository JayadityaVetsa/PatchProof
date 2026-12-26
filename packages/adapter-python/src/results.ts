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
  "            elif call.excinfo.errisinstance(Exception) and not call.excinfo.errisinstance((ImportError, OSError, MemoryError, RecursionError, SyntaxError)):",
  "                cls = call.excinfo.type",
  "                kind = ('' if cls.__module__ == 'builtins' else cls.__module__ + '.') + cls.__qualname__",
  "                try: message = str(call.excinfo.value)",
  "                except Exception: message = ''",
  "                if 0 < len(message) <= 512: calls.append([item.nodeid, 'exception', kind, message])",
  "                else: calls.append([item.nodeid, 'other'])",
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

type Call = [string, string, string?, string?];
function record(output: string): { calls: Call[]; errors: string[] } | undefined {
  const rows = output.split(/\r?\n/).filter((line) => line.startsWith("PATCHPROOF_PYTEST "));
  if (rows.length > 1) throw new Error("More than one pytest report");
  if (rows.length) return JSON.parse(rows[0]!.slice("PATCHPROOF_PYTEST ".length));
}
export function pytestNames(output: string): string[] | undefined {
  return record(output)
    ?.calls.map(([id]) => id)
    .sort();
}
export function pytestExceptions(output: string) {
  return record(output)?.calls.filter(([, status]) => status === "exception") ?? [];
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
      if (
        !Array.isArray(report.errors) ||
        report.errors.length ||
        !Array.isArray(report.calls) ||
        !report.calls.length
      )
        return invalid;
      const ids = new Set<string>();
      for (const call of report.calls) {
        const [id, status, type, message] = call;
        if (!Array.isArray(call) || typeof id !== "string" || ids.has(id)) return invalid;
        if (status === "exception") {
          if (
            phase !== "test" ||
            test?.granularity !== "case" ||
            context?.configuration.targetedTest ||
            call.length !== 4 ||
            typeof type !== "string" ||
            !type ||
            typeof message !== "string" ||
            !message
          )
            return invalid;
        } else if (!["pass", "assertion"].includes(status) || call.length !== 2) return invalid;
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
      if (report.calls.some(([, status]) => status === "exception")) {
        return !failed && result.exitCode === 1 ? "test_exception" : invalid;
      }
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
