import type { PatchProofReport } from "@patchproof/adapter-api";
import { z } from "zod";

const text = z.string();
const number = z.number().int().nonnegative();
const range = z.object({ startLine: number, endLine: number });
const diagnostics = z.array(
  z.object({
    code: text,
    severity: z.enum(["info", "warning", "error"]),
    summary: text,
    detail: text.optional(),
    remediation: text.optional(),
  }),
);
const evidence = z
  .object({
    command: z.object({
      display: text,
      executable: text.optional(),
      args: z.array(text).optional(),
      shell: text.optional(),
    }),
    cwdRole: z.enum(["source", "base", "head"]),
    startedAt: text,
    durationMs: number,
    exitCode: z.number().int().nullable(),
    signal: text.nullable(),
    outcome: z.enum([
      "assertion_failure",
      "test_exception",
      "pass",
      "infrastructure_failure",
      "timeout",
      "interrupted",
    ]),
    stdout: text,
    stderr: text,
    truncated: z.boolean(),
    pytestCases: z
      .object({
        total: number.positive(),
        outcomes: z
          .array(z.enum(["pass", "assertion", "exception", "other"]))
          .min(1)
          .max(20),
      })
      .refine(({ total, outcomes }) => outcomes.length === Math.min(total, 20))
      .optional(),
  })
  .optional();
const status = z.enum(["proven", "not_proven", "still_failing", "inconclusive"]);
const report = z.object({
  schemaVersion: z.literal(1),
  tool: z.object({ name: z.literal("patchproof"), version: text }),
  repository: z.object({
    root: z.literal("<repository>"),
    baseSha: text,
    headSha: text,
    projectRoot: text,
    dirtyOverride: z.boolean(),
  }),
  execution: z.object({
    adapter: z.enum(["javascript", "python"]),
    consent: z.enum(["ci", "configuration", "flag", "interactive"]),
    startedAt: text,
    durationMs: number,
  }),
  tests: z.array(
    z.object({
      id: text,
      file: text,
      displayName: text,
      granularity: z.enum(["file", "case"]),
      selection: z.object({
        changedRanges: z.array(range),
        sourceRange: range.optional(),
        reason: text,
        fallbackReason: text.optional(),
      }),
      status,
      base: evidence,
      head: evidence,
      diagnostics,
    }),
  ),
  suite: z.object({
    status: z.enum([
      "healthy",
      "improved",
      "pre_existing_failure",
      "regression",
      "inconclusive",
      "not_run",
    ]),
    base: evidence,
    head: evidence,
    diagnostics,
  }),
  aggregate: z.union([status, z.enum(["error", "no_tests", "regression"])]),
  diagnostics,
  limitations: z.array(text),
});

export function parseReport(json: string): PatchProofReport {
  let value;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error("Invalid JSON. Supply a check --format json report.");
  }
  const result = report.safeParse(value);
  if (!result.success)
    throw new Error(
      "Expected a PatchProof v1 check report. Invalid field: " +
        result.error.issues[0]?.path.join("."),
    );
  return result.data as PatchProofReport;
}
