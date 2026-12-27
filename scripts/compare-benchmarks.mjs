// Compare downloaded "check" artifacts. Publish only status data, never raw runner output.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { cases } from "./community-cases.mjs";
import assert from "node:assert/strict";

const [community, other, current] = process.argv.slice(2);
if (!current)
  throw Error(
    "Usage: node scripts/compare-benchmarks.mjs <baseline-community> <baseline-other> <candidate>",
  );
const all = await cases();

async function collect(roots) {
  const data = new Map();
  for (const root of roots) {
    for (const name of await readdir(root, { recursive: true })) {
      if (!name.endsWith(".check.json")) continue;
      const r = JSON.parse(await readFile(join(root, name), "utf8"));
      assert.equal(r.mode, "check");
      assert(!data.has(r.id), "Duplicate result: " + r.id);
      data.set(r.id, r);
    }
  }
  assert.equal(data.size, all.length, "Expected exactly one result per manifest entry");
  return data;
}

const before = await collect([community, other]);
const after = await collect([current]);
const targets = (r) => r.selectedTests.map((t) => t.id).sort();
const score = (r) =>
  r.selectedTests.filter((t) => t.status === "proven").length + "/" + r.selectedTests.length;
const status = (r) => r.actualStatus ?? "no report";
const groups = [
  ["Community", true],
  ["Earlier", false],
];
for (const [title, communityCase] of groups) {
  const items = all.filter((c) => (c.cohort === "community") === communityCase);
  console.log("## " + title + " (" + items.length + ")\n");
  const counts = [{}, {}];
  const lines = [];
  for (const item of items) {
    const a = before.get(item.id),
      b = after.get(item.id);
    for (const [index, r] of [a, b].entries()) {
      assert(r, "Missing " + item.id);
      for (const key of ["base", "head", "repository"])
        assert.equal(r[key], item[key], item.id + " " + key);
      const totals = counts[index],
        key = status(r);
      totals[key] = (totals[key] ?? 0) + 1;
    }
    const matched =
      a.actualStatus && b.actualStatus && JSON.stringify(targets(a)) === JSON.stringify(targets(b));
    if (communityCase) assert(matched, "Community targets differ: " + item.id);
    const pair = b.suite ? [b.suite.base.outcome, b.suite.head.outcome].join(" → ") : "—";
    lines.push(
      "| " +
        [
          item.id,
          status(a),
          status(b),
          score(a) + " → " + score(b),
          pair,
          matched ? "yes" : "review",
        ].join(" | ") +
        " |",
    );
  }
  for (const [i, c] of counts.entries())
    console.log(
      (i ? "Candidate" : "Baseline") +
        " recorded " +
        Object.entries(c)
          .sort()
          .map(([k, v]) => v + " " + k)
          .join(", ") +
        ".\n",
    );
  console.log("| Fix | Baseline | Candidate | Proven targets | Candidate suites | Same targets |");
  console.log("| --- | --- | --- | --- | --- | --- |");
  console.log(lines.join("\n") + "\n");
}
