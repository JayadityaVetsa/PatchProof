import type { Diagnostic, ProcessEvidence } from "@patchproof/adapter-api";

type Run = Pick<
  ProcessEvidence,
  "outcome" | "truncated" | "stdout" | "stderr" | "exitCode" | "signal"
>;

// These hints never participate in classification. Keep untrusted runner text out of summaries.
function explain(run: Run): [string, string] | undefined {
  if (run.outcome === "timeout")
    return [
      "TIMEOUT",
      "Check for a hanging test or unavailable service before increasing the timeout.",
    ];
  if (run.outcome === "interrupted" || run.signal)
    return ["INTERRUPTED", "Check runner cancellation and resource limits."];
  if (run.truncated)
    return [
      "TRUNCATED",
      "Reduce runner verbosity so the complete evidence fits in the output limit.",
    ];
  const log = run.stderr + "\n" + run.stdout;
  if (run.outcome === "test_exception" || run.outcome === "infrastructure_failure") {
    if (/data files are not available|SuiteNotFound|Cannot find the referencing suite/i.test(log))
      return [
        "TEST_DATA",
        "Check upstream build steps and pinned test data or submodules. Prepare the same data in both worktrees.",
      ];
    if (/FailedHealthCheck|hypothesis[.]errors[.]Unsatisfiable/.test(log))
      return [
        "PROPERTY_TEST",
        "Compare the Python and Hypothesis versions with the project's lockfile. Keep health checks enabled.",
      ];
    if (/['"]yield['"] keyword is allowed in fixtures|yield tests were removed/i.test(log))
      return [
        "GENERATOR",
        "The runner cannot collect legacy generator tests. Use a compatible suite command and verify the generated cases actually ran.",
      ];
    if (/_queue[.]Empty|queue[.]Empty/.test(log))
      return [
        "EVENT_TIMEOUT",
        "A queue wait expired. Reproduce on an idle runner and check event delivery before attributing this to the patch.",
      ];
  }
  if (run.outcome === "test_exception")
    return ["EXCEPTION", "Review the exception raised during the pytest test call."];
  if (run.outcome !== "infrastructure_failure") return;
  if (
    /ModuleNotFoundError|ImportError:|Cannot find (?:module|package)|ERR_MODULE_NOT_FOUND/i.test(
      log,
    )
  )
    return [
      "IMPORT",
      "An import failed. Compare the isolated setup with the project's CI dependencies and runtime.",
    ];
  if (
    /UnknownMarkWarning|not found in [`'"]?markers\b|unrecognized arguments:|async def functions are not natively supported|unknown config option/i.test(
      log,
    )
  )
    return [
      "CONFIG",
      "Check the test runner version, plugins and configuration used by upstream CI.",
    ];
  if (/no tests (?:ran|found)|found no collectors|error collecting|failed to collect/i.test(log))
    return [
      "COLLECTION",
      "Check collection, the selected ID and the working directory with inspect.",
    ];
  if (run.exitCode === 0 && /\b[1-9]\d* (?:skipped|xfailed|pending)\b/i.test(log))
    return [
      "SKIPPED",
      "Check skip conditions, optional dependencies and supported runtime versions.",
    ];
  if (run.exitCode === 1 && /^(?:E\s+)?(?:[\w.]+(?:Error|Exception)|Failed):/m.test(log))
    return [
      "EXCEPTION",
      "The runner reported an exception or an unverified failure. Inspect the traceback and confirm the intended assertion actually ran.",
    ];
  return [
    "EVIDENCE",
    "Review the exit code, runner output and selected test IDs for incomplete evidence.",
  ];
}
export function explainRun(phase: "suite" | "target", base: Run, head: Run): Diagnostic[] {
  const hints = new Map<string, Diagnostic>();
  for (const [role, run] of [
    ["Base", base],
    ["Head", head],
  ] as const) {
    const hint = explain(run);
    if (!hint) continue;
    const [kind, advice] = hint;
    const side = hints.has(kind) ? "Base and head" : role;
    hints.set(kind, {
      severity: "warning",
      code: "PP_" + phase.toUpperCase() + "_" + kind,
      summary: side + " " + phase + " (" + run.outcome + "). " + advice,
    });
  }
  return [...hints.values()];
}
