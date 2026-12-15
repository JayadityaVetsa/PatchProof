import {
  TOOL_VERSION,
  type PatchProofReport,
  type ProcessEvidence,
  type TestEvidence,
  type NormalizedOutcome,
} from "@patchproof/adapter-api";
const startedAt = "2026-12-12T17:42:10Z";

function run(
  role: "base" | "head",
  outcome: NormalizedOutcome,
  display: string,
  durationMs: number,
  output: string,
): ProcessEvidence {
  return {
    command: { display },
    cwdRole: role,
    startedAt,
    durationMs,
    exitCode: outcome === "pass" ? 0 : 1,
    signal: null,
    outcome,
    stdout: output,
    stderr: "",
    truncated: false,
  };
}
function sample(
  file: string,
  name: string,
  line: number,
  status: TestEvidence["status"],
  before: string,
  after = "1 passed",
): TestEvidence {
  const command = `vitest run ${file} -t "^${name}$"`;
  return {
    id: file + "::" + name,
    file,
    displayName: name,
    granularity: "case",
    status,
    selection: {
      changedRanges: [{ startLine: line, endLine: line + 3 }],
      sourceRange: { startLine: line, endLine: line + 3 },
      reason: "Changed lines overlap this test case.",
    },
    base: run(
      "base",
      status === "not_proven"
        ? "pass"
        : status === "inconclusive"
          ? "infrastructure_failure"
          : "assertion_failure",
      command,
      210 + line,
      before,
    ),
    head: run(
      "head",
      status === "still_failing" ? "assertion_failure" : "pass",
      command,
      176 + line,
      after,
    ),
    diagnostics:
      status === "inconclusive"
        ? [
            {
              code: "PP_UNVERIFIED_TARGET",
              severity: "warning",
              summary: "A missing module prevented the base test from running.",
              remediation: "Check the import path and install dependencies on both revisions.",
            },
          ]
        : [],
  };
}

export function sampleReport(): PatchProofReport {
  return {
    schemaVersion: 1,
    tool: { name: "patchproof", version: TOOL_VERSION },
    repository: {
      root: "<repository>",
      projectRoot: "checkout",
      baseSha: "9b2f0ae6ccf145efadbe5b6723f9d40e7f92d1f0",
      headSha: "c54ab328da92d07c4cc5bb491c5ca190b783304a",
      dirtyOverride: false,
    },
    execution: { startedAt, durationMs: 6840, adapter: "javascript", consent: "interactive" },
    tests: [
      sample(
        "tests/cart.test.ts",
        "Caps discounts at the subtotal",
        24,
        "proven",
        "AssertionError: expected -5 to be 0\n  at tests/cart.test.ts:26",
      ),
      sample(
        "tests/tax.test.ts",
        "Rounds half cents up",
        42,
        "proven",
        "AssertionError: expected 124 to be 125",
      ),
      sample("tests/cart.test.ts", "Preserves a positive balance", 33, "not_proven", "1 passed"),
      sample(
        "tests/shipping.test.ts",
        "Waives shipping above the threshold",
        12,
        "still_failing",
        "AssertionError: expected 8 to be 0",
        "AssertionError: expected 4 to be 0",
      ),
      sample(
        "tests/coupons.test.ts",
        "Rejects an expired coupon",
        55,
        "inconclusive",
        "Cannot find module 'coupon-clock'",
      ),
    ],
    suite: {
      status: "regression",
      base: run("base", "pass", "vitest run", 990, "28 passed"),
      head: run(
        "head",
        "assertion_failure",
        "vitest run",
        1218,
        "32 passed, 1 failed\nWaives shipping above the threshold",
      ),
      diagnostics: [
        {
          code: "PP_HEAD_SUITE_REGRESSION",
          severity: "error",
          summary: "The suite passed on base and failed on head.",
        },
      ],
    },
    aggregate: "regression",
    diagnostics: [],
    limitations: [
      "This example uses fictional commits and abbreviated output. No repository code ran.",
      "Each result applies only to the selected test and revisions.",
    ],
  };
}
