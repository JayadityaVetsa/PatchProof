import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { format } from "prettier";
import { cases } from "./community-cases.mjs";
const catalog = await cases();
const [dir, run, output] = process.argv.slice(2);
if (!dir || !/^\d+$/.test(run) || !output)
  throw Error("Usage: node scripts/summarize-community.mjs ARTIFACT_DIRECTORY RUN_ID OUTPUT.json");
const results = [];
function evidence(e) {
  return e ? { outcome: e.outcome, exitCode: e.exitCode } : null;
}
for (const file of (await readdir(dir, { recursive: true })).sort()) {
  if (!file.endsWith(".check.json")) continue;
  const r = JSON.parse(await readFile(join(dir, file), "utf8"));
  const c = catalog.find((c) => c.cohort === "community" && c.id === r.id);
  assert.ok(c && !results.some((row) => row.id === r.id), "Unknown or duplicate case " + r.id);
  for (const key of ["repository", "base", "head"]) assert.equal(r[key], c[key]);
  assert.equal(r.mode, "check");
  const tests = r.selectedTests.map((t) => {
    if (t.status === "proven")
      assert.deepEqual([t.base.outcome, t.head.outcome], ["assertion_failure", "pass"]);
    return {
      id: t.id,
      scope: t.granularity,
      status: t.status,
      base: evidence(t.base),
      head: evidence(t.head),
    };
  });
  if (r.actualStatus === "proven")
    assert.ok(tests.length && tests.every((t) => t.status === "proven"));
  results.push({
    id: c.id,
    repo: c.repo,
    base: c.base,
    head: c.head,
    version: r.tool?.version,
    recordedAt: r.recordedAt,
    durationMs: r.durationMs,
    aggregate: r.actualStatus ?? "unsupported",
    suite: r.suite ? { base: evidence(r.suite.base), head: evidence(r.suite.head) } : null,
    tests,
  });
}
assert.ok(results.length, "No check reports");
await writeFile(
  output,
  await format(
    JSON.stringify({
      workflowRun: "https://github.com/JayadityaVetsa/PatchProof/actions/runs/" + run,
      results,
    }),
    { parser: "json" },
  ),
  { flag: "wx" },
);
console.log("Recorded " + results.length + " cases. Review test IDs before publishing.");
