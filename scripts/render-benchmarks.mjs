import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { format } from "prettier";
const root = join(import.meta.dirname, "..");
const load = async (name) =>
  JSON.parse(await readFile(join(root, "benchmarks", name + ".json"), "utf8"));
const { cases } = await load("manifest");
const replay = await load("replay");
const original = await load("check-results");
assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
assert.equal(new Set(cases.map((c) => c.head)).size, cases.length);
const rows = cases.map((c) => {
  const current = c.cohort === "pytest-replay";
  const records = current ? replay : original;
  const matches = records.results.filter((r) => r.id === c.id);
  assert.equal(matches.length, 1, c.id);
  const [r] = matches;
  if (current) assert.deepEqual([r.base, r.head], [c.base, c.head]);
  const url = c.repository.replace(/\.git$/, "") + "/commit/" + c.head;
  const unit = current ? r.tests.map((t) => t.granularity).join(", ") : "archived";
  const status = current ? r.tests.map((t) => t.status).join(", ") : r.targetedStatus;
  return `| [${c.id}](${url}) | ${unit || "—"} | ${status || "—"} | ${current ? r.aggregate : r.aggregateStatus} |`;
});
const summary = await format(
  [
    `**${cases.length} fixes across ${new Set(cases.map((c) => c.repository)).size} repositories.** Each link opens the upstream change. The [June archive](${original.workflowRun}) used earlier evidence rules. The [December replay](${replay.workflowRun}) used PatchProof 0.1.0-alpha.4 with native pytest targeting. Each row counts one fix, even when several tests changed.`,
    "",
    "| Upstream fix | Scope | Target verdicts | Aggregate |",
    "|---|---|---|---|",
    ...rows,
  ].join("\n"),
  { parser: "markdown", printWidth: 100 },
);
await writeFile(
  join(root, "benchmarks", "RESULTS.md"),
  "# Historical benchmark results\n\n[Method and reproduction](README.md) · [December evidence](replay.json) · [June evidence](check-results.json)\n\n" +
    summary,
);
const path = join(root, "docs", "benchmarks", "index.md");
const page = await readFile(path, "utf8");
await writeFile(
  path,
  page.replace(
    /<!-- benchmark-summary:start -->[\s\S]*<!-- benchmark-summary:end -->/,
    "<!-- benchmark-summary:start -->\n\n" + summary + "\n<!-- benchmark-summary:end -->",
  ),
);
