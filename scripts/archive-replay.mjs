import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
const [directory, runId] = process.argv.slice(2);
if (!directory || !/^\d+$/.test(runId))
  throw Error("Expected an artifact directory and workflow run ID.");
const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const manifest = await read("benchmarks/manifest.json");
const results = [];
const files = await readdir(directory, { recursive: true });
function outcome({ outcome, exitCode }) {
  return { outcome, exitCode };
}
for (const item of manifest.cases.filter((c) => c.cohort === "pytest-replay")) {
  const matches = files.filter((file) => file.split(/[\\/]/).at(-1) === item.id + ".check.json");
  assert.equal(matches.length, 1, item.id);
  const report = await read(join(directory, matches[0]));
  for (const key of ["id", "base", "head", "repository"]) assert.equal(report[key], item[key]);
  assert.equal(report.mode, "check");
  const tests = report.selectedTests.map(({ id, granularity, status, base, head }) => {
    if (status === "proven")
      assert.deepEqual([base.outcome, head.outcome], ["assertion_failure", "pass"]);
    return {
      id,
      granularity,
      status,
      base: outcome(base),
      head: outcome(head),
      diagnostic: base.stdout
        .split("\n")
        .find((line) => /^E +/.test(line))
        ?.replace(/^E +/, "")
        .slice(0, 200),
    };
  });
  const suite = report.suite && {
    base: outcome(report.suite.base),
    head: outcome(report.suite.head),
  };
  if (report.actualStatus === "proven") {
    assert.ok(tests.length && tests.every((t) => t.status === "proven"));
    assert.deepEqual([suite.base.outcome, suite.head.outcome], ["pass", "pass"]);
  }
  results.push({
    id: item.id,
    base: item.base,
    head: item.head,
    tool: report.tool,
    recordedAt: report.recordedAt,
    durationMs: report.durationMs,
    aggregate: report.actualStatus ?? "unsupported",
    suite,
    tests,
  });
}
await writeFile(
  "benchmarks/replay.json",
  JSON.stringify(
    { workflowRun: "https://github.com/JayadityaVetsa/PatchProof/actions/runs/" + runId, results },
    null,
    2,
  ) + "\n",
);
