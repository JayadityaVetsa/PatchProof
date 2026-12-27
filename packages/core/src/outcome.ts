import type {
  AdapterContext,
  Diagnostic,
  ExpectedFailureRule,
  DiscoveredTest,
  ProcessEvidence,
  WorktreeContext,
} from "@patchproof/adapter-api";
import { executedNames } from "@patchproof/adapter-javascript";
import { pytestExceptions, pytestNames } from "@patchproof/adapter-python";

// Parameter IDs only become available when pytest collects the selected function.
export function groupFailureRules(
  tests: readonly DiscoveredTest[],
  rules: Readonly<Record<string, ExpectedFailureRule>>,
  allowParameters: boolean,
) {
  const grouped = new Map<string, Map<string, ExpectedFailureRule>>();
  const unknown: string[] = [];
  for (const [id, rule] of Object.entries(rules)) {
    const target =
      tests.find((t) => t.id === id) ??
      (allowParameters && id.endsWith("]")
        ? tests.find((t) => t.granularity === "case" && id.startsWith(t.id + "["))
        : undefined);
    if (!target) {
      unknown.push(id);
      continue;
    }
    if (
      (rule.source || rule.jsonschemaReplay) &&
      (!allowParameters || target.granularity !== "case")
    )
      throw new Error("Controlled replays require the built-in pytest runner and a test case.");
    const group = grouped.get(target.id) ?? new Map<string, ExpectedFailureRule>();
    group.set(id, rule);
    if (group.size > 1 && group.has(target.id))
      throw new Error(
        "Use either a function rule or individual pytest parameter rules for " + target.id,
      );
    grouped.set(target.id, group);
  }
  if (unknown.length)
    throw new Error("Expected-failure rules reference undiscovered tests: " + unknown.join(", "));
  return grouped;
}

// Called only after the built-in probe verified the same node IDs on both sides.
export function matchPytestExceptions(
  base: ProcessEvidence,
  rules?: ReadonlyMap<string, ExpectedFailureRule>,
): {
  status: "proven" | "not_proven" | "inconclusive";
  diagnostic: Diagnostic;
} {
  const exceptions = pytestExceptions(base.stdout + "\n" + base.stderr);
  if (!rules || !exceptions.length)
    return {
      status: "inconclusive",
      diagnostic: {
        code: "PP_EXCEPTION_UNCHECKED",
        severity: "warning",
        summary: "The base test raised an exception before passing on head.",
        remediation:
          "Review the traceback. Set tests.expectedFailures with the exact type and message for each failing pytest node ID.",
      },
    };
  const matches =
    exceptions.length === rules.size &&
    exceptions.every(([id, , type, message]) => {
      const rule = rules.get(id);
      return rule !== undefined && type === rule.type && message === rule.message;
    });
  return matches
    ? {
        status: "proven",
        diagnostic: {
          code: "PP_REASON_MATCH",
          severity: "info",
          summary:
            "All base exceptions exactly matched the configured pytest cases, types and messages.",
        },
      }
    : {
        status: "not_proven",
        diagnostic: {
          code: "PP_REASON_MISMATCH",
          severity: "warning",
          summary:
            "The base exceptions did not exactly match the configured pytest cases, types and messages.",
        },
      };
}

export function planTargets(
  tests: readonly DiscoveredTest[],
  context: AdapterContext,
): readonly DiscoveredTest[] {
  const template = context.configuration.targetedTest;
  const command = typeof template === "string" ? template : template?.join(" ");
  const fileOnly = !!command && !command.includes("{test_id}");
  const fallback = new Set(tests.filter((t) => t.parameterized || fileOnly).map((t) => t.file));
  const planned: DiscoveredTest[] = [];
  for (const test of tests) {
    if (test.changeKind === "deleted") {
      planned.push(test);
      continue;
    }
    const diagnostics = [...test.diagnostics];
    if (command)
      diagnostics.push({
        code: "PP_CUSTOM_TARGET",
        severity: "warning",
        summary:
          "A custom command controls execution. Check its selector and output before relying on the result.",
      });
    if (!fallback.has(test.file) || test.granularity === "file") {
      planned.push({ ...test, diagnostics });
      continue;
    }
    if (planned.some((t) => t.file === test.file)) continue;
    const id =
      context.projectRoot === "." ? test.file : test.file.slice(context.projectRoot.length + 1);
    const fallbackReason = fileOnly
      ? "The configured command does not select an individual test ID."
      : "Parameterized JavaScript names are determined at runtime.";
    planned.push({
      id,
      file: test.file,
      displayName: id,
      changeKind: test.changeKind,
      granularity: "file",
      changedRanges: test.changedRanges,
      selectionReason: test.selectionReason,
      fallbackReason,
      diagnostics: [
        ...diagnostics,
        { code: "PP_TARGET_FILE", severity: "warning", summary: fallbackReason },
      ],
    });
  }
  return planned;
}

export function verifyTargets(
  base: ProcessEvidence,
  head: ProcessEvidence,
  test: DiscoveredTest,
  context: WorktreeContext,
): Diagnostic | undefined {
  for (const run of [base, head]) {
    if (["timeout", "interrupted", "infrastructure_failure"].includes(run.outcome)) {
      return {
        code: "PP_UNVERIFIED_TARGET",
        severity: "warning",
        summary: "Unable to verify " + run.cwdRole + " execution (" + run.outcome + ").",
        remediation: run.truncated
          ? "Reduce runner output and retry."
          : "Check for a skipped test, mismatched selector, runtime error or incomplete runner output.",
      };
    }
  }
  const template = context.configuration.targetedTest;
  if (
    template &&
    !/\{test_(id|file)\}/.test(typeof template === "string" ? template : template.join(" "))
  ) {
    return {
      code: "PP_TARGET_UNSCOPED",
      severity: "warning",
      summary: "The custom command does not identify the selected test.",
      remediation: "Use {test_id} or {test_file} in an argument array.",
    };
  }
  const names = test.file.endsWith(".py") ? pytestNames : executedNames;
  const a = names(base.stdout + "\n" + base.stderr);
  const b = names(head.stdout + "\n" + head.stderr);
  if ((!a && !context.configuration.targetedTest) || JSON.stringify(a) !== JSON.stringify(b)) {
    return {
      code: "PP_TARGET_MISMATCH",
      severity: "error",
      summary: "Base and head did not execute the same set of tests.",
      remediation: "Check dynamic test names, parameter values and skip conditions.",
    };
  }
}
