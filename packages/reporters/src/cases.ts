import type { ProcessEvidence } from "@patchproof/adapter-api";

export function caseLines(run?: ProcessEvidence): string[] {
  const summary = run?.pytestCases;
  if (!summary) return [];
  const labels = {
    pass: "Pass",
    assertion: "Assertion failure",
    exception: "Runtime exception",
    other: "Other failure",
  };
  return [
    "Pytest parameter calls (execution order within this revision; not matched across revisions)",
    ...summary.outcomes.map((status, index) => `Case ${index + 1}: ${labels[status]}`),
    ...(summary.total > summary.outcomes.length
      ? [`${summary.total - summary.outcomes.length} additional cases omitted`]
      : []),
  ];
}
